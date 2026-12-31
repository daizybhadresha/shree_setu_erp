import { Router, type Response } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../db/prisma";
import { requireAuth, requireRoles, type AuthenticatedUser } from "../middleware/auth";

export const receiptsRouter = Router();
receiptsRouter.use(requireAuth);
const uuid = z.string().uuid();
const dateText = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const detailSchema = z.object({
  item_id: uuid,
  quantity: z.number().int().positive().max(Number.MAX_SAFE_INTEGER)
});
const lineSchema = z.object({
  item_id: uuid.nullable().optional(),
  bale_number: z.string().trim().min(1).max(100),
  quantity_received: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  item_details: z.array(detailSchema).default([])
});
const receiptSchema = z.object({
  factory_id: uuid,
  party_id: uuid.nullable().optional(),
  receipt_date: dateText,
  lr_number: z.string().trim().min(1).max(100),
  lr_date: dateText.nullable().optional(),
  saree_description: z.string().trim().max(500).nullable().optional(),
  challan_number: z.string().trim().max(100).nullable().optional(),
  challan_date: dateText.nullable().optional(),
  total_item_quantity: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).nullable().optional(),
  notes: z.string().nullable().optional(),
  lines: z.array(lineSchema).min(1)
}).superRefine((v, ctx) => {
  if (v.challan_date && !v.challan_number) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["challan_date"], message: "A challan date requires a challan number" });
  }
  const detailTotal = v.lines.reduce((sum, line) => sum + line.item_details.reduce((s, d) => s + d.quantity, 0), 0);
  if (v.total_item_quantity != null && detailTotal > v.total_item_quantity) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["total_item_quantity"], message: "Programmed quantity cannot exceed the received quantity" });
  }
});
const challanSchema = z.object({
  challan_number: z.string().trim().min(1).max(100),
  challan_date: dateText.nullable().optional()
});

type ReceiptInput = z.infer<typeof receiptSchema>;
type Tx = Prisma.TransactionClient;

function parseBody<T>(schema: z.ZodType<T>, value: unknown, res: Response): T | null {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    res.status(422).json({ detail: parsed.error.issues.map((issue) => ({
      loc: ["body", ...issue.path], msg: issue.message, type: issue.code
    })) });
    return null;
  }
  return parsed.data;
}
function org(user: AuthenticatedUser) { return user.organisationId; }
function asDate(value: string | null | undefined): Date | null {
  return value ? new Date(`${value}T00:00:00.000Z`) : null;
}
function dateOut(value: Date | null) {
  return value ? value.toISOString().slice(0,10) : null;
}
function nameInitials(name: string): string {
  const words = name.toUpperCase().replace(/[^A-Z0-9\s]/g, "").trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return words[0][0] + words[1][0];
  return (words.join("").slice(0,2) || "XX");
}
function latestSequence(numbers: string[]): number {
  return numbers.reduce((max, number) => {
    const suffix = number.split("-").at(-1) ?? "";
    const value = /^\d+$/.test(suffix) ? Number(suffix) : 0;
    return Math.max(max, value);
  }, 0);
}
function dbConflict(error: unknown, res: Response) {
  if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002","P2003","P2014"].includes(error.code)) {
    res.status(409).json({ detail: "Could not save the inward receipt" });
    return true;
  }
  return false;
}
function receiptOut(row: any, lines: any[], details: any[], items: any[]) {
  const itemNames = new Map(items.map((item: any) => [item.id, item.name]));
  const detailsByLine = new Map<string, any[]>();
  for (const detail of details) {
    const current = detailsByLine.get(detail.receiptLineId) ?? [];
    current.push({
      id: detail.id, item_id: detail.itemId,
      item_name: itemNames.get(detail.itemId) ?? "",
      quantity: Number(detail.quantity)
    });
    detailsByLine.set(detail.receiptLineId, current);
  }
  for (const list of detailsByLine.values()) list.sort((a,b) => a.item_name.localeCompare(b.item_name));
  return {
    id: row.id, receipt_number: row.receiptNumber, factory_id: row.factoryId, party_id: row.partyId,
    receipt_date: dateOut(row.receiptDate), lr_number: row.lrNumber, lr_date: dateOut(row.lrDate),
    saree_description: row.sareeDescription, challan_number: row.challanNumber,
    challan_date: dateOut(row.challanDate),
    total_item_quantity: row.totalItemQuantity == null ? null : Number(row.totalItemQuantity),
    notes: row.notes,
    lines: lines.map((line: any) => ({
      id: line.id, item_id: line.itemId, bale_number: line.baleNumber,
      quantity_received: Number(line.quantityReceived),
      item_details: detailsByLine.get(line.id) ?? []
    }))
  };
}
async function fetchReceiptOut(receiptId: string, organisationId: string) {
  const row = await prisma.inwardReceipt.findFirst({ where: { id: receiptId, organisationId } });
  if (!row) return null;
  const lines = await prisma.inwardReceiptLine.findMany({
    where: { receiptId, organisationId }, orderBy: { baleNumber: "asc" }
  });
  const details = lines.length ? await prisma.inwardReceiptItemDetail.findMany({
    where: { organisationId, receiptLineId: { in: lines.map(line => line.id) } }
  }) : [];
  const itemIds = [...new Set(details.map(detail => detail.itemId))];
  const items = itemIds.length ? await prisma.item.findMany({ where: { organisationId, id: { in: itemIds } }, select: { id: true, name: true } }) : [];
  return receiptOut(row, lines, details, items);
}
async function optionalOutwardRows<T>(query: () => Promise<T>, fallback: T): Promise<T> {
  try { return await query(); }
  catch (error: any) {
    if (error?.meta?.code === "1146" || error?.code === "ER_NO_SUCH_TABLE") return fallback;
    throw error;
  }
}
async function validateReceiptReferences(tx: Tx, payload: ReceiptInput, organisationId: string, oldItemIds: string[] = []) {
  const factory = await tx.factory.findFirst({
    where: { id: payload.factory_id, organisationId, OR: [{ isActive: true }, ...(oldItemIds.length ? [] : [])] }
  });
  if (!factory) return { error: "Factory or party not found" as const };
  if (payload.party_id) {
    const party = await tx.party.findFirst({ where: { id: payload.party_id, organisationId, isActive: true } });
    if (!party) return { error: "Factory or party not found" as const };
  }
  const itemIds = [...new Set([
    ...payload.lines.flatMap(line => line.item_id ? [line.item_id] : []),
    ...payload.lines.flatMap(line => line.item_details.map(detail => detail.item_id))
  ])];
  const items = itemIds.length ? await tx.item.findMany({
    where: { organisationId, id: { in: itemIds }, OR: [{ isActive: true }, { id: { in: oldItemIds } }] }
  }) : [];
  if (items.length !== itemIds.length) return { error: "One or more items are invalid" as const };
  const itemById = new Map(items.map(item => [item.id, item]));
  if (payload.lines.some(line => line.item_details.some(detail => itemById.get(detail.item_id)?.baseUom.toUpperCase() !== "PCS"))) {
    return { error: "Saree item details must use the PCS unit" as const };
  }
  return { factory, itemIds, itemById };
}

// POST /receipts — serialise receipt-number generation per factory with a row lock.
receiptsRouter.post("/receipts", requireRoles("admin","inventory"), async (req,res) => {
  const payload = parseBody(receiptSchema, req.body, res); if (!payload) return;
  const organisationId = org(req.user!);
  const baleNumbers = payload.lines.map(line => line.bale_number);
  if (new Set(baleNumbers).size !== baleNumbers.length) {
    res.status(422).json({detail:"Bale numbers must be unique"}); return;
  }
  try {
    const receiptId = await prisma.$transaction(async tx => {
      const factory = await tx.factory.findFirst({
        where: { id: payload.factory_id, organisationId, isActive: true }
      });
      const party = payload.party_id ? await tx.party.findFirst({
        where: { id: payload.party_id, organisationId, isActive: true }
      }) : null;
      if (!factory || (payload.party_id && !party)) throw Object.assign(new Error("Factory or party not found"), { httpStatus:404 });
      const refs = await validateReceiptReferences(tx,payload,organisationId);
      if ("error" in refs) throw Object.assign(new Error(refs.error), { httpStatus:422 });

      await tx.$queryRaw<Array<{id:string}>>`SELECT id FROM factories WHERE id = ${factory.id} AND organisation_id = ${organisationId} FOR UPDATE`;
      const prefix = `PAR-${new Date(payload.receipt_date+"T00:00:00.000Z").getUTCFullYear()}-${nameInitials(factory.name)}`;
      const existing = await tx.inwardReceipt.findMany({
        where:{organisationId,factoryId:factory.id,receiptNumber:{startsWith:prefix+"-"}},
        select:{receiptNumber:true}
      });
      const number = `${prefix}-${String(latestSequence(existing.map(x=>x.receiptNumber))+1).padStart(4,"0")}`;
      const detailsTotal = payload.lines.reduce((sum,line)=>sum+line.item_details.reduce((s,d)=>s+d.quantity,0),0);
      const total = payload.total_item_quantity ?? (detailsTotal || null);
      const receipt = await tx.inwardReceipt.create({data:{
        organisationId,factoryId:factory.id,partyId:payload.party_id ?? null,
        receiptNumber:number,receiptDate:asDate(payload.receipt_date)!,
        lrNumber:payload.lr_number,lrDate:asDate(payload.lr_date),
        sareeDescription:payload.saree_description || null,
        challanNumber:payload.challan_number || null,challanDate:asDate(payload.challan_date),
        totalItemQuantity:total == null ? null : BigInt(total),notes:payload.notes?.trim() || null,
        createdBy:req.user!.id
      }});
      for(const line of payload.lines){
        const createdLine=await tx.inwardReceiptLine.create({data:{
          organisationId,receiptId:receipt.id,itemId:line.item_id ?? null,baleNumber:line.bale_number,
          quantityReceived:BigInt(line.quantity_received)
        }});
        for(const detail of line.item_details){
          await tx.inwardReceiptItemDetail.create({data:{
            organisationId,receiptLineId:createdLine.id,itemId:detail.item_id,quantity:BigInt(detail.quantity)
          }});
        }
      }
      return receipt.id;
    });
    const output=await fetchReceiptOut(receiptId,organisationId);
    res.status(201).json(output);
  } catch(error:any) {
    if(error.httpStatus){res.status(error.httpStatus).json({detail:error.message});return;}
    if(!dbConflict(error,res))throw error;
  }
});

// GET /receipts
receiptsRouter.get("/receipts",async(req,res)=>{
  const limitValue=req.query.limit===undefined?100:Number(req.query.limit);
  if(!Number.isInteger(limitValue)||limitValue<1||limitValue>500){res.status(422).json({detail:"limit must be between 1 and 500"});return;}
  const organisationId=org(req.user!);
  const rows=await prisma.inwardReceipt.findMany({
    where:{organisationId},orderBy:[{receiptDate:"desc"},{createdAt:"desc"}],take:limitValue
  });
  const output=[];
  for(const row of rows){
    const item=await fetchReceiptOut(row.id,organisationId);
    if(item)output.push(item);
  }
  res.json(output);
});

// PUT /receipts/:id — V1 only permits editing receipts that contain exactly one bale.
receiptsRouter.put("/receipts/:receipt_id",requireRoles("admin","inventory"),async(req,res)=>{
  const receiptId=req.params.receipt_id;
  if(!uuid.safeParse(receiptId).success){res.status(422).json({detail:"Invalid receipt identifier"});return;}
  const payload=parseBody(receiptSchema,req.body,res);if(!payload)return;
  const organisationId=org(req.user!);
  try{
    await prisma.$transaction(async tx=>{
      await tx.$queryRaw<Array<{id:string}>>`SELECT id FROM inward_receipts WHERE id = ${receiptId} AND organisation_id = ${organisationId} FOR UPDATE`;
      const receipt=await tx.inwardReceipt.findFirst({where:{id:receiptId,organisationId}});
      if(!receipt)throw Object.assign(new Error("Receipt not found"),{httpStatus:404});
      const existingLines=await tx.inwardReceiptLine.findMany({
        where:{receiptId:receipt.id,organisationId},orderBy:{id:"asc"}
      });
      if(existingLines.length!==1||payload.lines.length!==1){
        throw Object.assign(new Error("This receipt must contain exactly one bale"),{httpStatus:422});
      }
      const existingLine=existingLines[0];
      const existingDetails=await tx.inwardReceiptItemDetail.findMany({
        where:{organisationId,receiptLineId:existingLine.id}
      });
      const oldItemIds=[...new Set([
        ...(existingLine.itemId?[existingLine.itemId]:[]),...existingDetails.map(d=>d.itemId)
      ])];
      const factory=await tx.factory.findFirst({
        where:{id:payload.factory_id,organisationId,OR:[{isActive:true},{id:receipt.factoryId}]}
      });
      const party=payload.party_id?await tx.party.findFirst({
        where:{id:payload.party_id,organisationId,OR:[{isActive:true},{id:receipt.partyId??""}]}
      }):null;
      if(!factory||(payload.party_id&&!party)){
        throw Object.assign(new Error("Factory or party not found"),{httpStatus:404});
      }
      const refs=await validateReceiptReferences(tx,payload,organisationId,oldItemIds);
      if("error" in refs)throw Object.assign(new Error(refs.error),{httpStatus:422});
      const linePayload=payload.lines[0];

      const issuedRows=await optionalOutwardRows(()=>tx.$queryRaw<Array<{documentType:string,totalQuantity:bigint|string|number}>>`
        SELECT d.document_type AS documentType, SUM(ol.quantity) AS totalQuantity
        FROM outward_document_lines ol
        INNER JOIN outward_documents d ON d.id=ol.document_id
        WHERE ol.organisation_id=${organisationId}
          AND d.organisation_id=${organisationId}
          AND d.deleted_at IS NULL
          AND ol.receipt_line_id=${existingLine.id}
        GROUP BY d.document_type`,[]);
      const issuedByType=new Map(issuedRows.map(row=>[row.documentType,Number(row.totalQuantity)]));
      const issuedQuantity=Math.max(issuedByType.get("DELIVERY_CHALLAN")??0,issuedByType.get("SUPPLIER_INVOICE")??0);
      const detailTotal=payload.lines.reduce((sum,line)=>sum+line.item_details.reduce((s,d)=>s+d.quantity,0),0);
      const newTotal=payload.total_item_quantity??(detailTotal||null);
      const newStockQuantity=newTotal??linePayload.quantity_received;

      const oldAllocation=new Map<string,number>();
      for(const detail of existingDetails)oldAllocation.set(detail.itemId,(oldAllocation.get(detail.itemId)??0)+Number(detail.quantity));
      const newAllocation=new Map<string,number>();
      for(const detail of linePayload.item_details)newAllocation.set(detail.item_id,(newAllocation.get(detail.item_id)??0)+detail.quantity);
      if(newAllocation.size && JSON.stringify([...newAllocation].sort())!==JSON.stringify([...oldAllocation].sort())){
        const usedRows=await optionalOutwardRows(()=>tx.$queryRaw<Array<{itemId:string;totalQuantity:bigint|string|number}>>`
          SELECT ol.item_id AS itemId, SUM(ol.quantity) AS totalQuantity
          FROM outward_document_lines ol
          INNER JOIN outward_documents d ON d.id=ol.document_id
          WHERE ol.organisation_id=${organisationId}
            AND d.organisation_id=${organisationId}
            AND d.deleted_at IS NULL
            AND ol.receipt_line_id=${existingLine.id}
            AND ol.item_id IS NOT NULL
          GROUP BY ol.item_id,d.document_type`,[]);
        if(usedRows.some(row=>(newAllocation.get(row.itemId)??0)<Number(row.totalQuantity))){
          throw Object.assign(new Error("Program allocation must cover the quantities already dispatched or invoiced"),{httpStatus:422});
        }
      }
      if(issuedQuantity){
        if(newStockQuantity<issuedQuantity){
          throw Object.assign(new Error(`Quantity cannot be lower than the ${issuedQuantity} already dispatched or invoiced`),{httpStatus:422});
        }
        if(receipt.factoryId!==payload.factory_id||receipt.partyId!==(payload.party_id??null)
          ||existingLine.itemId!==(linePayload.item_id??null)||existingLine.baleNumber!==linePayload.bale_number){
          throw Object.assign(new Error("Party, factory, item, and bale cannot change after dispatch has started"),{httpStatus:422});
        }
      }

      await tx.inwardReceipt.update({where:{id:receipt.id},data:{
        factoryId:payload.factory_id,partyId:payload.party_id??null,
        receiptDate:asDate(payload.receipt_date)!,lrNumber:payload.lr_number,
        ...(Object.prototype.hasOwnProperty.call(req.body,"lr_date")?{lrDate:asDate(payload.lr_date)}:{}),
        ...(Object.prototype.hasOwnProperty.call(req.body,"saree_description")?{sareeDescription:payload.saree_description||null}:{}),
        challanNumber:payload.challan_number||null,challanDate:asDate(payload.challan_date),
        totalItemQuantity:newTotal==null?null:BigInt(newTotal),notes:payload.notes?.trim()||null
      }});
      await tx.inwardReceiptLine.update({where:{id:existingLine.id},data:{
        itemId:linePayload.item_id??null,baleNumber:linePayload.bale_number,
        quantityReceived:BigInt(linePayload.quantity_received)
      }});
      await tx.inwardReceiptItemDetail.deleteMany({where:{organisationId,receiptLineId:existingLine.id}});
      for(const detail of linePayload.item_details){
        await tx.inwardReceiptItemDetail.create({data:{
          organisationId,receiptLineId:existingLine.id,itemId:detail.item_id,quantity:BigInt(detail.quantity)
        }});
      }
    });
    res.json(await fetchReceiptOut(receiptId,organisationId));
  }catch(error:any){
    if(error.httpStatus){res.status(error.httpStatus).json({detail:error.message});return;}
    if(!dbConflict(error,res))throw error;
  }
});

// DELETE /receipts/:id
receiptsRouter.delete("/receipts/:receipt_id",requireRoles("admin","inventory"),async(req,res)=>{
  const id=req.params.receipt_id;if(!uuid.safeParse(id).success){res.status(422).json({detail:"Invalid receipt identifier"});return;}
  const organisationId=org(req.user!);
  await prisma.$transaction(async tx=>{
    const receipt=await tx.inwardReceipt.findFirst({where:{id,organisationId}});
    if(!receipt)throw Object.assign(new Error("Receipt not found"),{httpStatus:404});
    const lines=await tx.inwardReceiptLine.findMany({where:{receiptId:id,organisationId}});
    const lineIds=lines.map(line=>line.id);
    if(lineIds.length){
      const linked=await optionalOutwardRows(()=>tx.$queryRaw<Array<{id:string}>>`
        SELECT id FROM outward_document_lines
        WHERE organisation_id=${organisationId} AND receipt_line_id IN (${Prisma.join(lineIds)})
        LIMIT 1`,[]);
      if(linked.length)throw Object.assign(new Error("This parcel cannot be deleted because it is linked to an outward document"),{httpStatus:409});
      await tx.inwardReceiptItemDetail.deleteMany({where:{organisationId,receiptLineId:{in:lineIds}}});
      await tx.inwardReceiptLine.deleteMany({where:{organisationId,id:{in:lineIds}}});
    }
    await tx.inwardReceipt.delete({where:{id}});
  }).then(()=>res.status(204).end()).catch((error:any)=>{
    if(error.httpStatus){res.status(error.httpStatus).json({detail:error.message});return;}
    throw error;
  });
});

// PATCH /receipts/:id/challan
receiptsRouter.patch("/receipts/:receipt_id/challan",async(req,res)=>{
  const id=req.params.receipt_id;if(!uuid.safeParse(id).success){res.status(422).json({detail:"Invalid receipt identifier"});return;}
  const payload=parseBody(challanSchema,req.body,res);if(!payload)return;
  const organisationId=org(req.user!);
  const result=await prisma.inwardReceipt.updateMany({
    where:{id,organisationId},data:{challanNumber:payload.challan_number,challanDate:asDate(payload.challan_date)}
  });
  if(!result.count){res.status(404).json({detail:"Receipt not found"});return;}
  res.json(await fetchReceiptOut(id,organisationId));
});
