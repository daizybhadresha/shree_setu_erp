import { Router, type Response } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../db/prisma";
import { requireAuth, requireRoles, type AuthenticatedUser } from "../middleware/auth";

export const outwardRouter = Router();
outwardRouter.use(requireAuth);

const uuid = z.string().uuid();
const dateText = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const date = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0,10) === value;
}, "Invalid calendar date");

function org(user: AuthenticatedUser) { return user.organisationId; }
function dateOut(value: Date | null | undefined) { return value ? value.toISOString().slice(0,10) : null; }
function money(value: Prisma.Decimal | number | null | undefined) { return value == null ? null : Number(value); }
function parseBody<T>(schema: z.ZodType<T>, value: unknown, res: Response): T | null {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    res.status(422).json({ detail: parsed.error.issues.map(issue => ({
      loc: ["body", ...issue.path], msg: issue.message, type: issue.code
    })) });
    return null;
  }
  return parsed.data;
}
function invalidId(id: string, res: Response) {
  if (!uuid.safeParse(id).success) { res.status(422).json({detail:"Invalid identifier"}); return true; }
  return false;
}
function ledgerOut(entry: any, extra: {partyName?:string|null;brokerageAmount?:number;reference?:string|null} = {}) {
  return {
    id:entry.id, outward_document_id:entry.outwardDocumentId ?? null, entry_type:entry.entryType,
    entry_date:dateOut(entry.entryDate), signed_amount:Number(entry.signedAmount),
    brokerage_amount:extra.brokerageAmount ?? Math.abs(Number(entry.signedAmount)),
    party_name:extra.partyName ?? null, reference:extra.reference ?? entry.reference ?? null,
    notes:entry.notes ?? null
  };
}
function outwardLineOut(line: any) {
  return {
    id:line.id, item_id:line.itemId, receipt_line_id:line.receiptLineId,
    item_name:line.itemName, bale_number:line.baleNumber,
    source_challan_number:line.sourceChallanNumber, source_challan_date:dateOut(line.sourceChallanDate),
    is_reject_return:line.isRejectReturn, quantity:Number(line.quantity),
    unit_rate:Number(line.unitRate), tax_rate:Number(line.taxRate),
    line_subtotal:Number(line.lineSubtotal), tax_amount:Number(line.taxAmount), line_total:Number(line.lineTotal)
  };
}
function outwardDocumentOut(document: any, lines: any[]) {
  return {
    id:document.id, document_type:document.documentType, document_number:document.documentNumber,
    document_date:dateOut(document.documentDate), due_date:dateOut(document.dueDate),
    entity_id:document.entityId, entity_name:document.entityName, entity_address:document.entityAddress,
    entity_mobile_number:document.entityMobileNumber, entity_email:document.entityEmail,
    entity_bank_account_holder:document.entityBankAccountHolder, entity_bank_name:document.entityBankName,
    entity_bank_branch:document.entityBankBranch, entity_bank_account_number:document.entityBankAccountNumber,
    entity_bank_ifsc:document.entityBankIfsc, entity_pan:document.entityPan, entity_gstin:document.entityGstin,
    entity_type:document.entityType, delivery_challan_number:document.deliveryChallanNumber,
    party_id:document.partyId, party_name:document.partyName, party_address:document.partyAddress,
    party_phone:document.partyPhone, party_gst_number:document.partyGstNumber,
    subtotal:Number(document.subtotal), tax_total:Number(document.taxTotal), grand_total:Number(document.grandTotal),
    broker_id:document.brokerId, brokerage_payer:document.brokeragePayer,
    brokerage_rate:money(document.brokerageRate), brokerage_amount:Number(document.brokerageAmount),
    tax_type:document.taxType, taxable_amount:money(document.taxableAmount), notes:document.notes,
    deleted_at:document.deletedAt ? document.deletedAt.toISOString() : null, lines:lines.map(outwardLineOut)
  };
}
async function outwardDocumentsOut(documents: any[], organisationId: string) {
  if (!documents.length) return [];
  const lines = await prisma.outwardDocumentLine.findMany({
    where:{organisationId,documentId:{in:documents.map(d=>d.id)}},
    orderBy:[{documentId:"asc"},{id:"asc"}]
  });
  const byDocument = new Map<string,any[]>();
  for(const line of lines) {
    const current=byDocument.get(line.documentId)??[];
    current.push(line);byDocument.set(line.documentId,current);
  }
  return documents.map(doc=>outwardDocumentOut(doc,byDocument.get(doc.id)??[]));
}
async function fetchOutwardDocument(documentId:string,organisationId:string) {
  const document=await prisma.outwardDocument.findFirst({where:{id:documentId,organisationId}});
  if(!document)return null;
  return (await outwardDocumentsOut([document],organisationId))[0];
}
function nameInitials(name: string): string {
  const words=name.toUpperCase().replace(/[^A-Z0-9\s]/g,"").trim().split(/\s+/).filter(Boolean);
  if(words.length>=2)return words[0][0]+words[1][0];
  return words.join("").slice(0,2)||"XX";
}
function latestNumericSequence(numbers: string[]): number {
  return numbers.reduce((max,n)=>{
    const suffix=n.split("-").at(-1)??"";
    return Math.max(max,/^\d+$/.test(suffix)?Number(suffix):0);
  },0);
}
async function nextDocumentNumber(tx: Prisma.TransactionClient, organisationId:string, entityId:string, entityName:string, documentDate:string, type:"SUPPLIER_INVOICE"|"DELIVERY_CHALLAN") {
  const year=new Date(documentDate+"T00:00:00.000Z").getUTCFullYear();
  const prefix=(type==="SUPPLIER_INVOICE"?"INV-":"DC-")+year+"-";
  const existing=await tx.outwardDocument.findMany({
    where:{organisationId,entityId,documentType:type,documentNumber:{startsWith:prefix}},
    select:{documentNumber:true}
  });
  return prefix+nameInitials(entityName)+"-"+String(latestNumericSequence(existing.map(x=>x.documentNumber))+1).padStart(4,"0");
}

// Broker ledger: company-paid brokerage affects the balance. Party-paid brokerage is
// displayed as an informational entry only, matching V1 bookkeeping behaviour.
outwardRouter.get("/brokers/:broker_id/ledger",async(req,res)=>{
  const id=req.params.broker_id;if(invalidId(id,res))return;
  const organisationId=org(req.user!);
  const broker=await prisma.broker.findFirst({where:{id,organisationId}});
  if(!broker){res.status(404).json({detail:"Broker not found"});return;}
  const entries=await prisma.brokerLedgerEntry.findMany({
    where:{organisationId,brokerId:id},orderBy:[{entryDate:"desc"},{createdAt:"desc"}]
  });
  const balance=entries.reduce((sum,e)=>sum+Number(e.signedAmount),0);
  const referencedIds=[...new Set(entries.flatMap(e=>e.outwardDocumentId?[e.outwardDocumentId]:[]))];
  const [documents,partyPaid]=await Promise.all([
    referencedIds.length?prisma.outwardDocument.findMany({where:{organisationId,id:{in:referencedIds}}}):Promise.resolve([]),
    prisma.outwardDocument.findMany({
      where:{organisationId,brokerId:id,brokeragePayer:"PARTY",deletedAt:null,
        documentType:"SUPPLIER_INVOICE",brokerageAmount:{gt:0}},
      orderBy:[{documentDate:"desc"},{createdAt:"desc"}]
    })
  ]);
  const documentById=new Map(documents.map(d=>[d.id,d]));
  const ledgerEntries=entries.map(entry=>{
    const document=entry.outwardDocumentId?documentById.get(entry.outwardDocumentId):undefined;
    return ledgerOut(entry,{
      partyName:document?.partyName??null,
      brokerageAmount:document?Number(document.brokerageAmount):Math.abs(Number(entry.signedAmount)),
      reference:entry.reference??document?.documentNumber??null
    });
  });
  ledgerEntries.push(...partyPaid.map(document=>({
    id:document.id,outward_document_id:document.id,entry_type:"PARTY_PAID",
    entry_date:dateOut(document.documentDate),signed_amount:0,
    brokerage_amount:Number(document.brokerageAmount),party_name:document.partyName,
    reference:document.documentNumber,notes:"Paid by party; excluded from broker balance"
  })));
  ledgerEntries.sort((a,b)=>(b.entry_date??"").localeCompare(a.entry_date??""));
  res.json({balance:Number(balance.toFixed(2)),entries:ledgerEntries});
});

const paymentSchema=z.object({
  entry_date:dateText,
  amount:z.coerce.number().positive().max(999999999999.99),
  reference:z.string().max(100).nullable().optional(),
  notes:z.string().nullable().optional()
});
outwardRouter.post("/brokers/:broker_id/payments",requireRoles("admin"),async(req,res)=>{
  const id=req.params.broker_id;if(invalidId(id,res))return;
  const body=parseBody(paymentSchema,req.body,res);if(!body)return;
  const organisationId=org(req.user!);
  const broker=await prisma.broker.findFirst({where:{id,organisationId}});
  if(!broker){res.status(404).json({detail:"Broker not found"});return;}
  if(!broker.isActive){res.status(409).json({detail:"Reactivate the broker before recording a payment"});return;}
  const entry=await prisma.brokerLedgerEntry.create({data:{
    organisationId,brokerId:id,outwardDocumentId:null,entryType:"PAYMENT",
    entryDate:new Date(body.entry_date+"T00:00:00.000Z"),
    signedAmount:new Prisma.Decimal(-body.amount),reference:body.reference||null,
    notes:body.notes??null,createdBy:req.user!.id
  }});
  res.status(201).json(ledgerOut(entry,{brokerageAmount:body.amount}));
});

outwardRouter.get("/outward",async(req,res)=>{
  const limit=req.query.limit===undefined?100:Number(req.query.limit);
  if(!Number.isInteger(limit)||limit<1||limit>500){res.status(422).json({detail:"limit must be between 1 and 500"});return;}
  const organisationId=org(req.user!);
  const documents=await prisma.outwardDocument.findMany({
    where:{organisationId,deletedAt:null},orderBy:[{documentDate:"desc"},{createdAt:"desc"}],take:limit
  });
  res.json(await outwardDocumentsOut(documents,organisationId));
});
outwardRouter.get("/outward/deleted",requireRoles("admin","inventory"),async(req,res)=>{
  const limit=req.query.limit===undefined?100:Number(req.query.limit);
  if(!Number.isInteger(limit)||limit<1||limit>500){res.status(422).json({detail:"limit must be between 1 and 500"});return;}
  const organisationId=org(req.user!);
  const documents=await prisma.outwardDocument.findMany({
    where:{organisationId,deletedAt:{not:null}},orderBy:[{deletedAt:"desc"},{id:"asc"}],take:limit
  });
  res.json(await outwardDocumentsOut(documents,organisationId));
});

type StockLineRow = {
  receiptLineId:string; itemId:string|null; itemName:string; baleNumber:string;
  receiptNumber:string; receiptDate:Date; totalItemQuantity:bigint|null; quantityReceived:bigint;
  partyId:string; partyName:string; lrNumber:string|null; challanNumber:string|null; challanDate:Date|null;
};
outwardRouter.get("/outward/stock",async(req,res)=>{
  const organisationId=org(req.user!);
  const rows=await prisma.$queryRawUnsafe<StockLineRow[]>(
    "SELECT l.id AS receiptLineId,l.item_id AS itemId, " +
    "COALESCE(CONCAT(parent.name,' - ',i.name),i.name,'Saree') AS itemName, " +
    "l.bale_number AS baleNumber,r.receipt_number AS receiptNumber,r.receipt_date AS receiptDate, " +
    "r.total_item_quantity AS totalItemQuantity,l.quantity_received AS quantityReceived, " +
    "p.id AS partyId,p.name AS partyName,r.lr_number AS lrNumber, " +
    "r.challan_number AS challanNumber,r.challan_date AS challanDate " +
    "FROM inward_receipt_lines l " +
    "INNER JOIN inward_receipts r ON r.id=l.receipt_id AND r.organisation_id=l.organisation_id " +
    "INNER JOIN parties p ON p.id=r.party_id AND p.organisation_id=r.organisation_id " +
    "LEFT JOIN items i ON i.id=l.item_id AND i.organisation_id=l.organisation_id " +
    "LEFT JOIN items parent ON parent.id=i.parent_item_id AND parent.organisation_id=i.organisation_id " +
    "WHERE l.organisation_id=? ORDER BY r.receipt_date ASC,l.bale_number ASC",
    organisationId
  );
  if(!rows.length){res.json([]);return;}
  const lineIds=rows.map(row=>row.receiptLineId);
  const inClause=lineIds.map(()=>"?").join(",");
  const details=await prisma.$queryRawUnsafe<Array<{receiptLineId:string;itemId:string;itemName:string;quantity:bigint}>>(
    "SELECT d.receipt_line_id AS receiptLineId,d.item_id AS itemId, " +
    "COALESCE(CONCAT(parent.name,' - ',i.name),i.name) AS itemName,d.quantity AS quantity " +
    "FROM inward_receipt_item_details d " +
    "INNER JOIN items i ON i.id=d.item_id AND i.organisation_id=d.organisation_id " +
    "LEFT JOIN items parent ON parent.id=i.parent_item_id AND parent.organisation_id=i.organisation_id " +
    "WHERE d.organisation_id=? AND d.receipt_line_id IN ("+inClause+")",
    organisationId,...lineIds
  );
  const usage=await prisma.$queryRawUnsafe<Array<{receiptLineId:string;documentType:string;quantity:bigint}>>(
    "SELECT ol.receipt_line_id AS receiptLineId,d.document_type AS documentType,SUM(ol.quantity) AS quantity " +
    "FROM outward_document_lines ol INNER JOIN outward_documents d ON d.id=ol.document_id AND d.organisation_id=ol.organisation_id " +
    "WHERE ol.organisation_id=? AND d.deleted_at IS NULL AND ol.receipt_line_id IN ("+inClause+") " +
    "AND d.document_type IN ('DELIVERY_CHALLAN','SUPPLIER_INVOICE') " +
    "GROUP BY ol.receipt_line_id,d.document_type",
    organisationId,...lineIds
  );
  const itemUsage=await prisma.$queryRawUnsafe<Array<{receiptLineId:string;itemId:string;documentType:string;quantity:bigint}>>(
    "SELECT ol.receipt_line_id AS receiptLineId,ol.item_id AS itemId,d.document_type AS documentType,SUM(ol.quantity) AS quantity " +
    "FROM outward_document_lines ol INNER JOIN outward_documents d ON d.id=ol.document_id AND d.organisation_id=ol.organisation_id " +
    "WHERE ol.organisation_id=? AND d.deleted_at IS NULL AND ol.receipt_line_id IN ("+inClause+") AND ol.item_id IS NOT NULL " +
    "GROUP BY ol.receipt_line_id,ol.item_id,d.document_type",
    organisationId,...lineIds
  );
  const usageMap=new Map<string,number>();
  for(const row of usage)usageMap.set(row.receiptLineId+"|"+row.documentType,Number(row.quantity));
  const itemUsageMap=new Map<string,number>();
  for(const row of itemUsage)itemUsageMap.set(row.receiptLineId+"|"+row.itemId+"|"+row.documentType,Number(row.quantity));
  const detailsByLine=new Map<string,Map<string,{name:string;quantity:number}>>();
  for(const detail of details){
    const items=detailsByLine.get(detail.receiptLineId)??new Map();
    const existing=items.get(detail.itemId);
    items.set(detail.itemId,{name:detail.itemName,quantity:(existing?.quantity??0)+Number(detail.quantity)});
    detailsByLine.set(detail.receiptLineId,items);
  }
  const result=rows.map(row=>{
    const total=Number(row.totalItemQuantity||row.quantityReceived);
    const dispatched=usageMap.get(row.receiptLineId+"|DELIVERY_CHALLAN")??0;
    const invoiced=usageMap.get(row.receiptLineId+"|SUPPLIER_INVOICE")??0;
    const itemDetails=[...(detailsByLine.get(row.receiptLineId)??new Map()).entries()].map(([itemId,item])=>{
      const itemInvoiced=itemUsageMap.get(row.receiptLineId+"|"+itemId+"|SUPPLIER_INVOICE")??0;
      const itemDispatched=itemUsageMap.get(row.receiptLineId+"|"+itemId+"|DELIVERY_CHALLAN")??0;
      return {
        item_id:itemId,item_name:item.name,quantity:item.quantity,
        invoice_available_quantity:Math.max(0,item.quantity-itemInvoiced),
        delivery_available_quantity:Math.max(0,item.quantity-itemDispatched),
        paired_available_quantity:Math.max(0,Math.min(item.quantity-itemInvoiced,item.quantity-itemDispatched,total-invoiced,total-dispatched))
      };
    });
    return {
      receipt_line_id:row.receiptLineId,item_id:row.itemId,item_name:row.itemName,bale_number:row.baleNumber,
      receipt_number:row.receiptNumber,receipt_date:dateOut(row.receiptDate)!,party_id:row.partyId,
      party_name:row.partyName,lr_number:row.lrNumber??"",challan_number:row.challanNumber,
      challan_date:dateOut(row.challanDate),received_quantity:total,
      available_quantity:Math.max(0,total-dispatched),
      invoice_available_quantity:Math.max(0,total-invoiced),
      paired_available_quantity:Math.max(0,Math.min(total-dispatched,total-invoiced)),
      item_details:itemDetails
    };
  }).filter(row=>row.available_quantity>0||row.invoice_available_quantity>0);
  res.json(result);
});
