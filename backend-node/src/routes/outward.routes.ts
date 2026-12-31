import { Router, type Response } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../db/prisma";
import { requireAuth, requireRoles, type AuthenticatedUser } from "../middleware/auth";

export const outwardRouter = Router();
outwardRouter.use(requireAuth);

const uuid = z.string().uuid();
function routeParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}
const dateText = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const date = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0,10) === value;
}, "Invalid calendar date");

function org(user: AuthenticatedUser) { return user.organisationId; }
function dateOut(value: Date | null | undefined) { return value ? value.toISOString().slice(0,10) : null; }
function money(value: Prisma.Decimal | number | null | undefined) { return value == null ? null : Number(value); }
function parseBody<S extends z.ZodTypeAny>(schema: S, value: unknown, res: Response): z.output<S> | null {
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
    brokerage_amount:extra.brokerageAmount ?? 0,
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
  const id=routeParam(req.params.broker_id);if(invalidId(id,res))return;
  const organisationId=org(req.user!);
  const broker=await prisma.broker.findFirst({where:{id,organisationId}});
  if(!broker){res.status(404).json({detail:"Broker not found"});return;}
  const entries=await prisma.brokerLedgerEntry.findMany({
    where:{organisationId,brokerId:id},orderBy:[{entryDate:"desc"},{createdAt:"desc"}]
  });
  const balance=entries.reduce((sum,e)=>sum.plus(e.signedAmount),decimal(0));
  const referencedIds=[...new Set(entries.flatMap(e=>e.outwardDocumentId?[e.outwardDocumentId]:[]))];
  const [documents,partyPaid]=await Promise.all([
    referencedIds.length?prisma.outwardDocument.findMany({where:{organisationId,id:{in:referencedIds}}}):Promise.resolve([]),
    prisma.outwardDocument.findMany({
      where:{organisationId,brokerId:id,brokeragePayer:"PARTY",deletedAt:null,
        documentType:"SUPPLIER_INVOICE",brokerageAmount:{gt:0}},
      orderBy:[{documentDate:"desc"},{createdAt:"desc"}]
    })
  ]);
  const documentById=new Map(documents.map(d=>[d.id,d] as const));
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
  const id=routeParam(req.params.broker_id);if(invalidId(id,res))return;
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
  res.status(201).json(ledgerOut(entry));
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


type OutwardLineInput = {
  item_id?: string | null; receipt_line_id?: string | null; quantity: number;
  unit_rate: number; tax_rate: number; is_reject_return: boolean;
};
const lineInputSchema=z.object({
  item_id:uuid.nullable().optional(),receipt_line_id:uuid.nullable().optional(),
  quantity:z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  unit_rate:z.coerce.number().min(0).max(999999999999.99).default(0),
  tax_rate:z.coerce.number().min(0).max(100).default(0),
  is_reject_return:z.boolean().default(false)
});
const outwardCreateSchema=z.object({
  document_type:z.enum(["SUPPLIER_INVOICE","DELIVERY_CHALLAN"]),
  entity_id:uuid,party_id:uuid,document_date:dateText,due_date:dateText.nullable().optional(),
  tax_type:z.enum(["NONE","CGST_SGST","IGST"]).default("CGST_SGST"),
  add_brokerage:z.boolean().default(false),broker_id:uuid.nullable().optional(),
  brokerage_payer:z.enum(["PARTY","COMPANY"]).nullable().optional(),
  brokerage_rate:z.coerce.number().min(0).max(100).nullable().optional(),
  notes:z.string().nullable().optional(),lines:z.array(lineInputSchema).min(1)
}).superRefine((v,ctx)=>{
  if(v.document_type==="SUPPLIER_INVOICE"){
    v.lines.forEach((line,index)=>{
      if(!line.item_id||line.is_reject_return)ctx.addIssue({code:z.ZodIssueCode.custom,path:["lines",index],message:"Supplier invoice lines require an item"});
    });
  } else {
    v.lines.forEach((line,index)=>{
      if(!line.receipt_line_id||(line.is_reject_return&&(line.unit_rate!==0||line.tax_rate!==0||line.item_id!=null))){
        ctx.addIssue({code:z.ZodIssueCode.custom,path:["lines",index],message:"Delivery challan lines must reference an inward bale"});
      }
    });
    if(v.due_date)ctx.addIssue({code:z.ZodIssueCode.custom,path:["due_date"],message:"Delivery challans cannot have a due date"});
  }
});

type PreparedLine = {
  itemId:string|null;receiptLineId:string|null;itemName:string;baleNumber:string|null;
  sourceChallanNumber:string|null;sourceChallanDate:Date|null;isRejectReturn:boolean;
  quantity:number;unitRate:Prisma.Decimal;taxRate:Prisma.Decimal;
  lineSubtotal:Prisma.Decimal;taxAmount:Prisma.Decimal;lineTotal:Prisma.Decimal;
};
function decimal(value:number|string|Prisma.Decimal) { return new Prisma.Decimal(value); }
function round2(value:Prisma.Decimal) { return value.toDecimalPlaces(2,Prisma.Decimal.ROUND_HALF_UP); }
async function resolveBrokerage(tx:Prisma.TransactionClient,organisationId:string,add:boolean,brokerId:string|undefined|null,payer:string|undefined|null,rate:number|undefined|null) {
  if(!add)return {broker:null,payer:null,rate:null};
  const broker=brokerId?await tx.broker.findFirst({where:{id:brokerId,organisationId,isActive:true}}):null;
  if(brokerId&&!broker)throw Object.assign(new Error("Broker is invalid"),{httpStatus:422});
  if(!broker)return {broker:null,payer:null,rate:null};
  return {broker,payer:payer||"PARTY",rate:rate==null?Number(broker.defaultBrokerageRate):rate};
}
function calculateInvoiceTax(lines:PreparedLine[],subtotal:Prisma.Decimal,taxType:string,brokerageDeduction:Prisma.Decimal) {
  const taxable=round2(subtotal.minus(brokerageDeduction));
  if(taxable.lessThan(0))throw Object.assign(new Error("Brokerage cannot exceed the invoice subtotal"),{httpStatus:422});
  let taxTotal=decimal(0),allocated=decimal(0);
  lines.forEach((line,index)=>{
    let lineBrokerage=decimal(0);
    if(!brokerageDeduction.isZero()&&!subtotal.isZero()){
      if(index===lines.length-1)lineBrokerage=brokerageDeduction.minus(allocated);
      else{
        lineBrokerage=round2(brokerageDeduction.mul(line.lineSubtotal).div(subtotal));
        allocated=allocated.plus(lineBrokerage);
      }
    }
    const taxableLine=round2(line.lineSubtotal.minus(lineBrokerage));
    const lineTax=taxType==="NONE"?decimal(0):round2(taxableLine.mul(line.taxRate).div(100));
    line.taxAmount=lineTax;line.lineTotal=taxableLine.plus(lineTax);taxTotal=taxTotal.plus(lineTax);
  });
  return {taxableAmount:taxable,taxTotal:round2(taxTotal),subtotal};
}
async function lockEntity(tx:Prisma.TransactionClient,entityId:string,organisationId:string) {
  await tx.$queryRaw<Array<{id:string}>>`SELECT id FROM legal_entities WHERE id = ${entityId} AND organisation_id = ${organisationId} FOR UPDATE`;
  return tx.legalEntity.findFirst({where:{id:entityId,organisationId,status:"ACTIVE"}});
}
function documentSnapshot(entity:any,party:any,organisationId:string,createdBy:string) {
  return {
    organisationId,entityId:entity.id,partyId:party.id,
    entityName:entity.legalName,entityAddress:entity.address,entityMobileNumber:entity.mobileNumber,
    entityEmail:entity.email,entityBankAccountHolder:entity.bankAccountHolder,entityBankName:entity.bankName,
    entityBankBranch:entity.bankBranch,entityBankAccountNumber:entity.bankAccountNumber,
    entityBankIfsc:entity.bankIfsc,entityPan:entity.pan,entityGstin:entity.gstin,entityType:entity.entityType,
    partyName:party.name,partyAddress:party.address,partyPhone:party.phone,partyGstNumber:party.gstNumber,
    createdBy
  };
}
async function addLedgerEntry(tx:Prisma.TransactionClient,organisationId:string,brokerId:string,documentId:string,entryType:string,entryDate:Date,amount:Prisma.Decimal,createdBy:string) {
  return tx.brokerLedgerEntry.create({data:{
    organisationId,brokerId,outwardDocumentId:documentId,entryType,entryDate,
    signedAmount:amount,createdBy
  }});
}
async function sourceUsage(tx:Prisma.TransactionClient,organisationId:string,lineIds:string[],documentType:string) {
  if(!lineIds.length)return new Map<string,number>();
  const rows=await tx.$queryRawUnsafe<Array<{receiptLineId:string;quantity:bigint}>>(
    "SELECT ol.receipt_line_id AS receiptLineId,SUM(ol.quantity) AS quantity " +
    "FROM outward_document_lines ol INNER JOIN outward_documents d ON d.id=ol.document_id AND d.organisation_id=ol.organisation_id " +
    "WHERE ol.organisation_id=? AND d.deleted_at IS NULL AND d.document_type=? AND ol.receipt_line_id IN ("+
    lineIds.map(()=>"?").join(",")+") GROUP BY ol.receipt_line_id",
    organisationId,documentType,...lineIds
  );
  return new Map(rows.map(row=>[row.receiptLineId,Number(row.quantity)] as const));
}
function toDocumentLine(input:PreparedLine,organisationId:string,documentId:string) {
  return {
    organisationId,documentId,itemId:input.itemId,receiptLineId:input.receiptLineId,itemName:input.itemName,
    baleNumber:input.baleNumber,sourceChallanNumber:input.sourceChallanNumber,sourceChallanDate:input.sourceChallanDate,
    isRejectReturn:input.isRejectReturn,quantity:BigInt(input.quantity),unitRate:input.unitRate,taxRate:input.taxRate,
    lineSubtotal:input.lineSubtotal,taxAmount:input.taxAmount,lineTotal:input.lineTotal
  };
}

outwardRouter.post("/outward",requireRoles("admin","inventory"),async(req,res)=>{
  const payload=parseBody(outwardCreateSchema,req.body,res);if(!payload)return;
  const organisationId=org(req.user!);
  try{
    const documentId=await prisma.$transaction(async tx=>{
      const entity=await lockEntity(tx,payload.entity_id,organisationId);
      if(!entity)throw Object.assign(new Error("An active legal entity is required"),{httpStatus:422});
      const party=await tx.party.findFirst({where:{id:payload.party_id,organisationId,isActive:true}});
      if(!party)throw Object.assign(new Error("Party is invalid"),{httpStatus:422});
      const brokerage=payload.document_type==="SUPPLIER_INVOICE"
        ?await resolveBrokerage(tx,organisationId,payload.add_brokerage,payload.broker_id,payload.brokerage_payer,payload.brokerage_rate)
        :{broker:null,payer:null,rate:null};

      let prepared:PreparedLine[]=[];
      let subtotal=decimal(0),taxTotal=decimal(0),taxableAmount:Prisma.Decimal|null=null;
      let brokerageAmount=decimal(0);
      const itemById=new Map<string,any>();
      if(payload.document_type==="SUPPLIER_INVOICE"){
        const itemIds=[...new Set(payload.lines.flatMap(line=>line.item_id?[line.item_id]:[]))];
        const items=await tx.item.findMany({where:{organisationId,id:{in:itemIds},isActive:true}});
        for(const item of items)itemById.set(item.id,item);
        if(itemById.size!==itemIds.length)throw Object.assign(new Error("One or more invoice items are invalid"),{httpStatus:422});
        const parentIds=[...new Set(items.flatMap(item=>item.parentItemId?[item.parentItemId]:[]))];
        const parents=parentIds.length?await tx.item.findMany({where:{organisationId,id:{in:parentIds}}}):[];
        const parentById=new Map(parents.map(item=>[item.id,item] as const));
        const sourceIds=[...new Set(payload.lines.flatMap(line=>line.receipt_line_id?[line.receipt_line_id]:[]))];
        const sourceById=new Map<string,{line:any;receipt:any}>();
        if(sourceIds.length){
          await tx.$queryRawUnsafe("SELECT id FROM inward_receipt_lines WHERE organisation_id=? AND id IN ("+sourceIds.map(()=>"?").join(",")+") ORDER BY id FOR UPDATE",organisationId,...sourceIds);
          const sources=await tx.inwardReceiptLine.findMany({where:{organisationId,id:{in:sourceIds}}});
          const receipts=await tx.inwardReceipt.findMany({where:{organisationId,id:{in:[...new Set(sources.map(s=>s.receiptId))]}}});
          const receiptById=new Map(receipts.map(r=>[r.id,r] as const));
          for(const line of sources){const receipt=receiptById.get(line.receiptId);if(receipt)sourceById.set(line.id,{line,receipt});}
          if(sourceById.size!==sourceIds.length)throw Object.assign(new Error("One or more selected bales are invalid"),{httpStatus:422});
          if([...sourceById.values()].some(source=>source.receipt.partyId!==party.id))
            throw Object.assign(new Error("Selected bales must belong to the invoice party"),{httpStatus:422});
          const used=await sourceUsage(tx,organisationId,sourceIds,"SUPPLIER_INVOICE");
          const requested=new Map<string,number>();
          for(const line of payload.lines)if(line.receipt_line_id)
            requested.set(line.receipt_line_id,(requested.get(line.receipt_line_id)??0)+line.quantity);
          for(const [sourceId,quantity] of requested){
            const source=sourceById.get(sourceId)!;
            const received=Number(source.receipt.totalItemQuantity||source.line.quantityReceived);
            const available=received-(used.get(sourceId)??0);
            if(quantity>available)throw Object.assign(new Error("Bale "+source.line.baleNumber+" has only "+available+" pieces available to invoice"),{httpStatus:422});
          }
        }
        for(const line of payload.lines){
          const item=itemById.get(line.item_id!)!;
          const parent=item.parentItemId?parentById.get(item.parentItemId):null;
          const source=line.receipt_line_id?sourceById.get(line.receipt_line_id):undefined;
          const unitRate=decimal(line.unit_rate),taxRate=decimal(line.tax_rate);
          const lineSubtotal=round2(unitRate.mul(line.quantity));
          const lineTax=round2(lineSubtotal.mul(taxRate).div(100));
          subtotal=subtotal.plus(lineSubtotal);taxTotal=taxTotal.plus(lineTax);
          prepared.push({
            itemId:item.id,receiptLineId:source?.line.id??null,
            itemName:parent?parent.name+" - "+item.name:item.name,baleNumber:source?.line.baleNumber??null,
            sourceChallanNumber:source?.receipt.challanNumber??null,sourceChallanDate:source?.receipt.challanDate??null,
            isRejectReturn:false,quantity:line.quantity,unitRate,taxRate,lineSubtotal,taxAmount:lineTax,lineTotal:lineSubtotal.plus(lineTax)
          });
        }
      }else{
        const sourceIds=payload.lines.map(line=>line.receipt_line_id!);
        if(new Set(sourceIds).size!==sourceIds.length)
          throw Object.assign(new Error("A bale can only appear once per challan"),{httpStatus:422});
        await tx.$queryRawUnsafe("SELECT id FROM inward_receipt_lines WHERE organisation_id=? AND id IN ("+sourceIds.map(()=>"?").join(",")+") ORDER BY id FOR UPDATE",organisationId,...sourceIds);
        const sources=await tx.inwardReceiptLine.findMany({where:{organisationId,id:{in:sourceIds}}});
        if(sources.length!==sourceIds.length)throw Object.assign(new Error("One or more selected bales are invalid"),{httpStatus:422});
        const receipts=await tx.inwardReceipt.findMany({where:{organisationId,id:{in:[...new Set(sources.map(s=>s.receiptId))]}}});
        const receiptById=new Map(receipts.map(r=>[r.id,r]));
        if(sources.some(line=>receiptById.get(line.receiptId)?.partyId!==party.id))
          throw Object.assign(new Error("Selected bales must belong to the challan party"),{httpStatus:422});
        const inactiveRows=await tx.$queryRawUnsafe<Array<{id:string}>>(
          "SELECT i.id FROM items i WHERE i.organisation_id=? AND i.is_active=0 AND ("+
          "i.id IN (SELECT item_id FROM inward_receipt_lines WHERE organisation_id=? AND id IN ("+sourceIds.map(()=>"?").join(",")+")) OR "+
          "i.id IN (SELECT item_id FROM inward_receipt_item_details WHERE organisation_id=? AND receipt_line_id IN ("+sourceIds.map(()=>"?").join(",")+"))) LIMIT 1",
          organisationId,organisationId,...sourceIds,organisationId,...sourceIds
        );
        if(inactiveRows.length)throw Object.assign(new Error("Reactivate the bale's items before dispatch"),{httpStatus:422});
        const used=await sourceUsage(tx,organisationId,sourceIds,"DELIVERY_CHALLAN");
        const sourceById=new Map(sources.map(s=>[s.id,s] as const));
        const itemIds=[...new Set(sources.flatMap(s=>s.itemId?[s.itemId]:[]))];
        const items=itemIds.length?await tx.item.findMany({where:{organisationId,id:{in:itemIds}}}):[];
        const itemById=new Map(items.map(item=>[item.id,item] as const));
        for(const line of payload.lines){
          const source=sourceById.get(line.receipt_line_id!)!;
          const receipt=receiptById.get(source.receiptId)!;
          const received=Number(receipt.totalItemQuantity||source.quantityReceived);
          const available=received-(used.get(source.id)??0);
          if(line.quantity>available)throw Object.assign(new Error("Bale "+source.baleNumber+" has only "+available+" pieces available"),{httpStatus:422});
          const item=source.itemId?itemById.get(source.itemId):null;
          if(source.itemId&&!item)throw Object.assign(new Error("A selected bale has an invalid item"),{httpStatus:422});
          prepared.push({
            itemId:line.is_reject_return?null:(item?.id??null),receiptLineId:source.id,
            itemName:line.is_reject_return?"Reject Return":(item?.name??"Saree"),
            baleNumber:source.baleNumber,sourceChallanNumber:receipt.challanNumber,sourceChallanDate:receipt.challanDate,
            isRejectReturn:line.is_reject_return,quantity:line.quantity,unitRate:decimal(0),taxRate:decimal(0),
            lineSubtotal:decimal(0),taxAmount:decimal(0),lineTotal:decimal(0)
          });
        }
      }

      subtotal=round2(subtotal);
      if(payload.document_type==="SUPPLIER_INVOICE"){
        brokerageAmount=brokerage.rate==null?decimal(0):round2(subtotal.mul(brokerage.rate).div(100));
        const deduction=brokerage.payer==="PARTY"?brokerageAmount:decimal(0);
        const calculated=calculateInvoiceTax(prepared,subtotal,payload.tax_type,deduction);
        taxableAmount=calculated.taxableAmount;taxTotal=calculated.taxTotal;subtotal=calculated.subtotal;
      }else{taxableAmount=null;taxTotal=decimal(0);}
      const type=payload.document_type;
      const documentNumber=await nextDocumentNumber(tx,organisationId,entity.id,entity.legalName,payload.document_date,type);
      const snapshot=documentSnapshot(entity,party,organisationId,req.user!.id);
      const document=await tx.outwardDocument.create({data:{
        ...snapshot,documentType:type,documentNumber,documentDate:new Date(payload.document_date+"T00:00:00.000Z"),
        dueDate:payload.due_date?new Date(payload.due_date+"T00:00:00.000Z"):null,
        deliveryChallanNumber:null,subtotal,taxTotal,grandTotal:taxableAmount?taxableAmount.plus(taxTotal):decimal(0),
        brokerId:brokerage.broker?.id??null,brokeragePayer:brokerage.payer,
        brokerageRate:brokerage.rate==null?null:decimal(brokerage.rate),brokerageAmount,
        taxType:type==="SUPPLIER_INVOICE"?payload.tax_type:"NONE",taxableAmount,
        notes:payload.notes?.trim()||null
      }});
      await tx.outwardDocumentLine.createMany({data:prepared.map(line=>toDocumentLine(line,organisationId,document.id))});
      if(type==="SUPPLIER_INVOICE"){
        for(const line of payload.lines){
          if(!line.item_id)continue;
          const item=itemById.get(line.item_id)!;
          const agreedRate=decimal(line.unit_rate);
          const existing=await tx.partyItemRate.findUnique({
            where:{organisationId_partyId_itemId:{organisationId,partyId:party.id,itemId:item.id}}
          });
          if(item.defaultRate&&agreedRate.equals(item.defaultRate)&&(!existing||!existing.isActive||existing.effectiveFrom>new Date(payload.document_date+"T00:00:00.000Z")))continue;
          await tx.partyItemRate.upsert({
            where:{organisationId_partyId_itemId:{organisationId,partyId:party.id,itemId:item.id}},
            create:{organisationId,partyId:party.id,itemId:item.id,agreedRate,effectiveFrom:new Date(payload.document_date+"T00:00:00.000Z"),isActive:true},
            update:{agreedRate,effectiveFrom:new Date(payload.document_date+"T00:00:00.000Z"),isActive:true}
          });
        }
      }
      if(brokerage.broker&&brokerage.payer==="COMPANY"&&brokerageAmount.greaterThan(0)){
        await addLedgerEntry(tx,organisationId,brokerage.broker.id,document.id,"ACCRUAL",new Date(payload.document_date+"T00:00:00.000Z"),brokerageAmount,req.user!.id);
      }
      return document.id;
    });
    res.status(201).json(await fetchOutwardDocument(documentId,organisationId));
  }catch(error:any){
    if(error.httpStatus){res.status(error.httpStatus).json({detail:error.message});return;}
    if(error instanceof Prisma.PrismaClientKnownRequestError&&["P2002","P2003","P2014"].includes(error.code)){
      res.status(409).json({detail:"Could not save outward document"});return;
    }
    throw error;
  }
});


const pairedLineSchema=z.object({
  item_id:uuid.nullable().optional(),receipt_line_id:uuid,
  quantity:z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  unit_rate:z.coerce.number().min(0).max(999999999999.99).default(0),
  tax_rate:z.coerce.number().min(0).max(100).default(0),
  is_reject_return:z.boolean().default(false)
}).superRefine((line,ctx)=>{
  if(line.is_reject_return){
    if(line.item_id!=null||line.unit_rate!==0||line.tax_rate!==0)
      ctx.addIssue({code:z.ZodIssueCode.custom,path:[],message:"Reject returns must not have an item, rate, or tax"});
  }else if(!line.item_id){
    ctx.addIssue({code:z.ZodIssueCode.custom,path:["item_id"],message:"Select an item for each non-reject line"});
  }
});
const pairedCreateSchema=z.object({
  entity_id:uuid,party_id:uuid,document_date:dateText,
  tax_type:z.enum(["NONE","CGST_SGST","IGST"]).default("CGST_SGST"),
  add_brokerage:z.boolean().default(false),broker_id:uuid.nullable().optional(),
  brokerage_payer:z.enum(["PARTY","COMPANY"]).nullable().optional(),
  brokerage_rate:z.coerce.number().min(0).max(100).nullable().optional(),
  notes:z.string().nullable().optional(),lines:z.array(pairedLineSchema).min(1)
}).superRefine((payload,ctx)=>{
  if(!payload.lines.some(line=>!line.is_reject_return))
    ctx.addIssue({code:z.ZodIssueCode.custom,path:["lines"],message:"At least one invoice item is required"});
});

outwardRouter.post("/outward/paired",requireRoles("admin","inventory"),async(req,res)=>{
  const payload=parseBody(pairedCreateSchema,req.body,res);if(!payload)return;
  const organisationId=org(req.user!);
  try{
    const ids=await prisma.$transaction(async tx=>{
      const entity=await lockEntity(tx,payload.entity_id,organisationId);
      if(!entity)throw Object.assign(new Error("An active legal entity is required"),{httpStatus:422});
      const party=await tx.party.findFirst({where:{id:payload.party_id,organisationId,isActive:true}});
      if(!party)throw Object.assign(new Error("Party is invalid"),{httpStatus:422});
      const brokerage=await resolveBrokerage(tx,organisationId,payload.add_brokerage,payload.broker_id,payload.brokerage_payer,payload.brokerage_rate);

      const sourceIds=[...new Set(payload.lines.map(line=>line.receipt_line_id))];
      await tx.$queryRawUnsafe("SELECT id FROM inward_receipt_lines WHERE organisation_id=? AND id IN ("+
        sourceIds.map(()=>"?").join(",")+") ORDER BY id FOR UPDATE",organisationId,...sourceIds);
      const sources=await tx.inwardReceiptLine.findMany({where:{organisationId,id:{in:sourceIds}}});
      const receipts=await tx.inwardReceipt.findMany({where:{organisationId,id:{in:[...new Set(sources.map(s=>s.receiptId))]}}});
      const receiptById=new Map(receipts.map(receipt=>[receipt.id,receipt] as const));
      const sourceById=new Map(sources.map(line=>[line.id,{line,receipt:receiptById.get(line.receiptId)}] as const));
      if(sourceById.size!==sourceIds.length||[...sourceById.values()].some(source=>!source.receipt))
        throw Object.assign(new Error("One or more selected bales are invalid"),{httpStatus:422});
      if([...sourceById.values()].some(source=>source.receipt!.partyId!==party.id))
        throw Object.assign(new Error("Selected bales must belong to the selected party"),{httpStatus:422});

      const rejectBaleIds=[...new Set(payload.lines.filter(line=>line.is_reject_return).map(line=>line.receipt_line_id))];
      if(rejectBaleIds.length){
        const inactive=await tx.$queryRawUnsafe<Array<{id:string}>>(
          "SELECT i.id FROM items i WHERE i.organisation_id=? AND i.is_active=0 AND ("+
          "i.id IN (SELECT item_id FROM inward_receipt_lines WHERE organisation_id=? AND id IN ("+rejectBaleIds.map(()=>"?").join(",")+")) OR "+
          "i.id IN (SELECT item_id FROM inward_receipt_item_details WHERE organisation_id=? AND receipt_line_id IN ("+rejectBaleIds.map(()=>"?").join(",")+"))) LIMIT 1",
          organisationId,organisationId,...rejectBaleIds,organisationId,...rejectBaleIds
        );
        if(inactive.length)throw Object.assign(new Error("Reactivate the bale's items before returning them"),{httpStatus:422});
      }

      const itemIds=[...new Set(payload.lines.filter(line=>!line.is_reject_return&&line.item_id).map(line=>line.item_id!))];
      const items=itemIds.length?await tx.item.findMany({where:{organisationId,id:{in:itemIds},isActive:true}}):[];
      const itemById=new Map(items.map(item=>[item.id,item] as const));
      if(itemById.size!==itemIds.length)throw Object.assign(new Error("One or more selected items are invalid"),{httpStatus:422});
      if(items.some(item=>item.baseUom.toUpperCase()!=="PCS"))
        throw Object.assign(new Error("Outward saree items must use the PCS unit"),{httpStatus:422});
      const parentIds=[...new Set(items.flatMap(item=>item.parentItemId?[item.parentItemId]:[]))];
      const parents=parentIds.length?await tx.item.findMany({where:{organisationId,id:{in:parentIds}}}):[];
      const parentById=new Map(parents.map(item=>[item.id,item]));
      const detailRows=await tx.inwardReceiptItemDetail.findMany({where:{organisationId,receiptLineId:{in:sourceIds}}});
      const detailsByLine=new Map<string,Map<string,number>>();
      for(const detail of detailRows){
        const map=detailsByLine.get(detail.receiptLineId)??new Map<string,number>();
        map.set(detail.itemId,(map.get(detail.itemId)??0)+Number(detail.quantity));
        detailsByLine.set(detail.receiptLineId,map);
      }

      const usageRows=await tx.$queryRawUnsafe<Array<{receiptLineId:string;itemId:string|null;documentType:string;quantity:bigint}>>(
        "SELECT ol.receipt_line_id AS receiptLineId,ol.item_id AS itemId,d.document_type AS documentType,SUM(ol.quantity) AS quantity "+
        "FROM outward_document_lines ol INNER JOIN outward_documents d ON d.id=ol.document_id AND d.organisation_id=ol.organisation_id "+
        "WHERE ol.organisation_id=? AND d.deleted_at IS NULL AND ol.receipt_line_id IN ("+sourceIds.map(()=>"?").join(",")+") "+
        "GROUP BY ol.receipt_line_id,ol.item_id,d.document_type",
        organisationId,...sourceIds
      );
      const usedLine=new Map<string,number>(),usedItem=new Map<string,number>();
      for(const row of usageRows){
        usedLine.set(row.receiptLineId+"|"+row.documentType,(usedLine.get(row.receiptLineId+"|"+row.documentType)??0)+Number(row.quantity));
        if(row.itemId)usedItem.set(row.receiptLineId+"|"+row.itemId+"|"+row.documentType,Number(row.quantity));
      }
      const requestedLine=new Map<string,number>(),requestedItem=new Map<string,number>();
      for(const line of payload.lines){
        requestedLine.set(line.receipt_line_id,(requestedLine.get(line.receipt_line_id)??0)+line.quantity);
        if(!line.is_reject_return&&line.item_id){
          const key=line.receipt_line_id+"|"+line.item_id;
          requestedItem.set(key,(requestedItem.get(key)??0)+line.quantity);
          const allocated=detailsByLine.get(line.receipt_line_id);
          if(allocated&&allocated.size&&!allocated.has(line.item_id))
            throw Object.assign(new Error("Selected item is not listed in the selected bale"),{httpStatus:422});
        }
      }
      for(const [sourceId,requested] of requestedLine){
        const source=sourceById.get(sourceId)!;
        const received=Number(source.receipt!.totalItemQuantity||source.line.quantityReceived);
        const invoiceAvailable=received-(usedLine.get(sourceId+"|SUPPLIER_INVOICE")??0);
        const deliveryAvailable=received-(usedLine.get(sourceId+"|DELIVERY_CHALLAN")??0);
        if(requested>invoiceAvailable)
          throw Object.assign(new Error("Bale "+source.line.baleNumber+" has only "+Math.max(0,invoiceAvailable)+" pieces available to invoice"),{httpStatus:422});
        if(requested>deliveryAvailable)
          throw Object.assign(new Error("Bale "+source.line.baleNumber+" has only "+Math.max(0,deliveryAvailable)+" pieces available to dispatch"),{httpStatus:422});
      }
      for(const [key,requested] of requestedItem){
        const [sourceId,itemId]=key.split("|");
        const allocated=detailsByLine.get(sourceId);
        if(!allocated||!allocated.size)continue;
        const quantity=allocated.get(itemId)??0;
        const invoiceAvailable=quantity-(usedItem.get(sourceId+"|"+itemId+"|SUPPLIER_INVOICE")??0);
        const deliveryAvailable=quantity-(usedItem.get(sourceId+"|"+itemId+"|DELIVERY_CHALLAN")??0);
        if(requested>Math.min(invoiceAvailable,deliveryAvailable))
          throw Object.assign(new Error("Selected item has only "+Math.max(0,Math.min(invoiceAvailable,deliveryAvailable))+" pieces available"),{httpStatus:422});
      }

      const invoiceLines:PreparedLine[]=[],challanLines:PreparedLine[]=[];
      let subtotal=decimal(0);
      for(const line of payload.lines){
        const source=sourceById.get(line.receipt_line_id)!;
        const stockLine=source.line,receipt=source.receipt!;
        if(line.is_reject_return){
          const reject:PreparedLine={
            itemId:null,receiptLineId:stockLine.id,itemName:"Reject Return",baleNumber:stockLine.baleNumber,
            sourceChallanNumber:receipt.challanNumber,sourceChallanDate:receipt.challanDate,isRejectReturn:true,
            quantity:line.quantity,unitRate:decimal(0),taxRate:decimal(0),lineSubtotal:decimal(0),taxAmount:decimal(0),lineTotal:decimal(0)
          };
          invoiceLines.push({...reject});challanLines.push({...reject});continue;
        }
        const item=itemById.get(line.item_id!)!;
        const parent=item.parentItemId?parentById.get(item.parentItemId):null;
        const itemName=parent?parent.name+" - "+item.name:item.name;
        const unitRate=decimal(line.unit_rate),taxRate=decimal(line.tax_rate);
        const lineSubtotal=round2(unitRate.mul(line.quantity));
        const lineTax=round2(lineSubtotal.mul(taxRate).div(100));
        subtotal=subtotal.plus(lineSubtotal);
        const sourceData={
          itemId:item.id,receiptLineId:stockLine.id,itemName,baleNumber:stockLine.baleNumber,
          sourceChallanNumber:receipt.challanNumber,sourceChallanDate:receipt.challanDate,
          isRejectReturn:false,quantity:line.quantity
        };
        invoiceLines.push({...sourceData,unitRate,taxRate,lineSubtotal,taxAmount:lineTax,lineTotal:lineSubtotal.plus(lineTax)});
        challanLines.push({...sourceData,unitRate:decimal(0),taxRate:decimal(0),lineSubtotal:decimal(0),taxAmount:decimal(0),lineTotal:decimal(0)});
      }
      subtotal=round2(subtotal);
      const brokerageAmount=brokerage.rate==null?decimal(0):round2(subtotal.mul(brokerage.rate).div(100));
      const brokerageDeduction=brokerage.payer==="PARTY"?brokerageAmount:decimal(0);
      const calculated=calculateInvoiceTax(invoiceLines,subtotal,payload.tax_type,brokerageDeduction);
      const invoiceNumber=await nextDocumentNumber(tx,organisationId,entity.id,entity.legalName,payload.document_date,"SUPPLIER_INVOICE");
      const challanNumber=await nextDocumentNumber(tx,organisationId,entity.id,entity.legalName,payload.document_date,"DELIVERY_CHALLAN");
      const snapshot=documentSnapshot(entity,party,organisationId,req.user!.id);
      const date=new Date(payload.document_date+"T00:00:00.000Z");
      const invoice=await tx.outwardDocument.create({data:{
        ...snapshot,documentType:"SUPPLIER_INVOICE",documentNumber:invoiceNumber,documentDate:date,dueDate:null,
        deliveryChallanNumber:challanNumber,subtotal:calculated.subtotal,taxTotal:calculated.taxTotal,
        grandTotal:calculated.taxableAmount.plus(calculated.taxTotal),brokerId:brokerage.broker?.id??null,
        brokeragePayer:brokerage.payer,brokerageRate:brokerage.rate==null?null:decimal(brokerage.rate),
        brokerageAmount,taxType:payload.tax_type,taxableAmount:calculated.taxableAmount,notes:payload.notes?.trim()||null
      }});
      const challan=await tx.outwardDocument.create({data:{
        ...snapshot,documentType:"DELIVERY_CHALLAN",documentNumber:challanNumber,documentDate:date,dueDate:null,
        deliveryChallanNumber:null,subtotal:decimal(0),taxTotal:decimal(0),grandTotal:decimal(0),
        taxType:"CGST_SGST",taxableAmount:null,notes:payload.notes?.trim()||null
      }});
      await tx.outwardDocumentLine.createMany({data:invoiceLines.map(line=>toDocumentLine(line,organisationId,invoice.id))});
      await tx.outwardDocumentLine.createMany({data:challanLines.map(line=>toDocumentLine(line,organisationId,challan.id))});
      for(const line of payload.lines){
        if(line.is_reject_return||!line.item_id)continue;
        const item=itemById.get(line.item_id)!;
        const agreedRate=decimal(line.unit_rate);
        const existing=await tx.partyItemRate.findUnique({
          where:{organisationId_partyId_itemId:{organisationId,partyId:party.id,itemId:item.id}}
        });
        if(item.defaultRate&&agreedRate.equals(item.defaultRate)&&(!existing||!existing.isActive||existing.effectiveFrom>date))continue;
        await tx.partyItemRate.upsert({
          where:{organisationId_partyId_itemId:{organisationId,partyId:party.id,itemId:item.id}},
          create:{organisationId,partyId:party.id,itemId:item.id,agreedRate,effectiveFrom:date,isActive:true},
          update:{agreedRate,effectiveFrom:date,isActive:true}
        });
      }
      if(brokerage.broker&&brokerage.payer==="COMPANY"&&brokerageAmount.greaterThan(0))
        await addLedgerEntry(tx,organisationId,brokerage.broker.id,invoice.id,"ACCRUAL",date,brokerageAmount,req.user!.id);
      return {invoiceId:invoice.id,challanId:challan.id};
    });
    const [invoice,deliveryChallan]=await Promise.all([
      fetchOutwardDocument(ids.invoiceId,organisationId),fetchOutwardDocument(ids.challanId,organisationId)
    ]);
    res.status(201).json({invoice,delivery_challan:deliveryChallan});
  }catch(error:any){
    if(error.httpStatus){res.status(error.httpStatus).json({detail:error.message});return;}
    if(error instanceof Prisma.PrismaClientKnownRequestError&&["P2002","P2003","P2014"].includes(error.code)){
      res.status(409).json({detail:"Could not save outward documents"});return;
    }
    throw error;
  }
});


type GroupResult = {documents:any[];lines:any[]};
async function loadAndLockDocumentGroup(tx:Prisma.TransactionClient,organisationId:string,documentId:string):Promise<GroupResult>{
  const document=await tx.outwardDocument.findFirst({where:{id:documentId,organisationId}});
  if(!document)throw Object.assign(new Error("Outward document not found"),{httpStatus:404});
  await tx.$queryRaw<Array<{id:string}>>`SELECT id FROM legal_entities WHERE id = ${document.entityId} AND organisation_id = ${organisationId} FOR UPDATE`;
  let partners:any[]=[];
  if(document.documentType==="SUPPLIER_INVOICE"&&document.deliveryChallanNumber){
    partners=await tx.outwardDocument.findMany({where:{
      organisationId,entityId:document.entityId,documentType:"DELIVERY_CHALLAN",
      documentNumber:document.deliveryChallanNumber
    }});
  }else if(document.documentType==="DELIVERY_CHALLAN"){
    partners=await tx.outwardDocument.findMany({where:{
      organisationId,entityId:document.entityId,documentType:"SUPPLIER_INVOICE",
      deliveryChallanNumber:document.documentNumber
    }});
  }
  if(partners.length>1||(document.documentType==="SUPPLIER_INVOICE"&&document.deliveryChallanNumber&&!partners.length)){
    throw Object.assign(new Error("Linked outward documents could not be found uniquely"),{httpStatus:409});
  }
  const ids=[document.id,...partners.map(p=>p.id)];
  await tx.$queryRawUnsafe("SELECT id FROM outward_documents WHERE organisation_id=? AND id IN ("+
    ids.map(()=>"?").join(",")+") ORDER BY id FOR UPDATE",organisationId,...ids);
  const locked=await tx.outwardDocument.findMany({where:{organisationId,id:{in:ids}}});
  if(locked.some(p=>p.partyId!==document.partyId))
    throw Object.assign(new Error("Linked outward documents have different parties"),{httpStatus:409});
  const byId=new Map(locked.map(row=>[row.id,row] as const));
  return {documents:ids.map(id=>byId.get(id)).filter(Boolean),lines:await tx.outwardDocumentLine.findMany({where:{organisationId,documentId:{in:ids}}})};
}
async function lockSourceLines(tx:Prisma.TransactionClient,organisationId:string,lines:any[]){
  const sourceIds=[...new Set(lines.flatMap(line=>line.receiptLineId?[line.receiptLineId]:[]))];
  if(sourceIds.length){
    const found=await tx.$queryRawUnsafe<Array<{id:string}>>(
      "SELECT id FROM inward_receipt_lines WHERE organisation_id=? AND id IN ("+
      sourceIds.map(()=>"?").join(",")+") ORDER BY id FOR UPDATE",organisationId,...sourceIds
    );
    if(found.length!==sourceIds.length)
      throw Object.assign(new Error("A source parcel no longer exists"),{httpStatus:409});
  }
  return sourceIds;
}
outwardRouter.delete("/outward/:document_id",requireRoles("admin","inventory"),async(req,res)=>{
  const id=routeParam(req.params.document_id);if(invalidId(id,res))return;
  const organisationId=org(req.user!);
  const ids=await prisma.$transaction(async tx=>{
    const group=await loadAndLockDocumentGroup(tx,organisationId,id);
    if(group.documents.some(document=>document.deletedAt!==null))
      throw Object.assign(new Error("Document is already deleted or its linked document has a different status"),{httpStatus:409});
    await lockSourceLines(tx,organisationId,group.lines);
    const deletedAt=new Date();
    await tx.outwardDocument.updateMany({where:{organisationId,id:{in:group.documents.map(d=>d.id)}},data:{deletedAt}});
    for(const document of group.documents){
      if(document.documentType==="SUPPLIER_INVOICE"&&document.brokerId&&document.brokeragePayer==="COMPANY"&&Number(document.brokerageAmount)>0){
        await addLedgerEntry(tx,organisationId,document.brokerId,document.id,"REVERSAL",
          new Date(deletedAt.toISOString().slice(0,10)+"T00:00:00.000Z"),
          decimal(document.brokerageAmount).negated(),req.user!.id);
      }
    }
    return group.documents.map(document=>document.id);
  }).catch((error:any)=>{
    if(error.httpStatus){res.status(error.httpStatus).json({detail:error.message});return null;}
    throw error;
  });
  if(!ids)return;
  const documents=await prisma.outwardDocument.findMany({where:{organisationId,id:{in:ids}}});
  const byId=new Map(documents.map(document=>[document.id,document] as const));
  const ordered=ids.map(documentId=>byId.get(documentId)).filter(Boolean);
  res.json(await outwardDocumentsOut(ordered,organisationId));
});

outwardRouter.post("/outward/:document_id/restore",requireRoles("admin","inventory"),async(req,res)=>{
  const id=routeParam(req.params.document_id);if(invalidId(id,res))return;
  const organisationId=org(req.user!);
  const ids=await prisma.$transaction(async tx=>{
    const group=await loadAndLockDocumentGroup(tx,organisationId,id);
    if(group.documents.some(document=>document.deletedAt===null))
      throw Object.assign(new Error("Document is not deleted or its linked document has a different status"),{httpStatus:409});
    const sourceIds=await lockSourceLines(tx,organisationId,group.lines);
    const entityIds=[...new Set(group.documents.map(d=>d.entityId))];
    const partyIds=[...new Set(group.documents.map(d=>d.partyId))];
    const brokerIds=[...new Set(group.documents.flatMap(d=>d.brokerId?[d.brokerId]:[]))];
    const itemIds=[...new Set(group.lines.flatMap(line=>line.itemId?[line.itemId]:[]))];
    const [inactiveEntity,inactiveParty,inactiveBroker,inactiveItem]=await Promise.all([
      tx.legalEntity.findFirst({where:{organisationId,id:{in:entityIds},status:{not:"ACTIVE"}}}),
      tx.party.findFirst({where:{organisationId,id:{in:partyIds},isActive:false}}),
      brokerIds.length?tx.broker.findFirst({where:{organisationId,id:{in:brokerIds},isActive:false}}):Promise.resolve(null),
      itemIds.length?tx.item.findFirst({where:{organisationId,id:{in:itemIds},isActive:false}}):Promise.resolve(null)
    ]);
    if(inactiveEntity||inactiveParty||inactiveBroker||inactiveItem)
      throw Object.assign(new Error("Reactivate the document's party, legal entity, broker, and items before restoring it"),{httpStatus:409});
    const unspecifiedBales=[...new Set(group.lines.flatMap(line=>line.receiptLineId&&!line.itemId?[line.receiptLineId]:[]))];
    if(unspecifiedBales.length){
      const inactiveBaleItem=await tx.$queryRawUnsafe<Array<{id:string}>>(
        "SELECT i.id FROM items i WHERE i.organisation_id=? AND i.is_active=0 AND "+
        "i.id IN (SELECT item_id FROM inward_receipt_lines WHERE organisation_id=? AND id IN ("+
        unspecifiedBales.map(()=>"?").join(",")+") UNION SELECT item_id FROM inward_receipt_item_details WHERE organisation_id=? AND receipt_line_id IN ("+
        unspecifiedBales.map(()=>"?").join(",")+")) LIMIT 1",
        organisationId,organisationId,...unspecifiedBales,organisationId,...unspecifiedBales
      );
      if(inactiveBaleItem.length)
        throw Object.assign(new Error("Reactivate the bale's items before restoring the document"),{httpStatus:409});
    }

    const sources=sourceIds.length?await tx.inwardReceiptLine.findMany({where:{organisationId,id:{in:sourceIds}}}):[];
    const receipts=sources.length?await tx.inwardReceipt.findMany({where:{organisationId,id:{in:[...new Set(sources.map(s=>s.receiptId))]}}}):[];
    const receiptById=new Map(receipts.map(receipt=>[receipt.id,receipt]));
    const sourceById=new Map(sources.map(source=>[source.id,{source,receipt:receiptById.get(source.receiptId)}]));
    if(sourceById.size!==sourceIds.length)
      throw Object.assign(new Error("A source parcel no longer exists"),{httpStatus:409});
    const documentById=new Map(group.documents.map(document=>[document.id,document] as const));
    for(const line of group.lines){
      if(!line.receiptLineId)continue;
      const pair=sourceById.get(line.receiptLineId)!;
      if(pair.receipt!.partyId!==documentById.get(line.documentId)!.partyId||
        (line.baleNumber&&line.baleNumber!==pair.source.baleNumber)){
        throw Object.assign(new Error("A source parcel's party or bale has changed"),{httpStatus:409});
      }
    }
    const detailRows=sourceIds.length?await tx.inwardReceiptItemDetail.findMany({where:{organisationId,receiptLineId:{in:sourceIds}}}):[];
    const limits=new Map<string,number>();
    const sourceDetailLines=new Set<string>();
    for(const detail of detailRows){
      sourceDetailLines.add(detail.receiptLineId);
      const key=detail.receiptLineId+"|"+detail.itemId;
      limits.set(key,(limits.get(key)??0)+Number(detail.quantity));
    }
    const activeUsage=sourceIds.length?await tx.$queryRawUnsafe<Array<{receiptLineId:string;itemId:string|null;documentType:string;quantity:bigint}>>(
      "SELECT ol.receipt_line_id AS receiptLineId,ol.item_id AS itemId,d.document_type AS documentType,SUM(ol.quantity) AS quantity "+
      "FROM outward_document_lines ol INNER JOIN outward_documents d ON d.id=ol.document_id AND d.organisation_id=ol.organisation_id "+
      "WHERE ol.organisation_id=? AND d.deleted_at IS NULL AND ol.receipt_line_id IN ("+
      sourceIds.map(()=>"?").join(",")+") GROUP BY ol.receipt_line_id,ol.item_id,d.document_type",
      organisationId,...sourceIds
    ):[];

    const totalUsed=new Map<string,number>(),itemUsed=new Map<string,number>();
    for(const row of activeUsage){
      const key=row.receiptLineId+"|"+row.documentType;
      totalUsed.set(key,(totalUsed.get(key)??0)+Number(row.quantity));
      if(row.itemId)itemUsed.set(row.receiptLineId+"|"+row.itemId+"|"+row.documentType,Number(row.quantity));
    }
    for(const line of group.lines){
      if(!line.receiptLineId)continue;
      const pair=sourceById.get(line.receiptLineId)!;
      const document=documentById.get(line.documentId)!;
      const total=Number(pair.receipt!.totalItemQuantity||pair.source.quantityReceived);
      const key=line.receiptLineId+"|"+document.documentType;
      totalUsed.set(key,(totalUsed.get(key)??0)+Number(line.quantity));
      if(totalUsed.get(key)!>total)
        throw Object.assign(new Error("Bale "+pair.source.baleNumber+" no longer has enough available quantity to restore"),{httpStatus:409});
      if(line.itemId&&sourceDetailLines.has(line.receiptLineId)){
        const itemKey=line.receiptLineId+"|"+line.itemId;
        const available=limits.get(itemKey)??0;
        const typeKey=line.receiptLineId+"|"+line.itemId+"|"+document.documentType;
        itemUsed.set(typeKey,(itemUsed.get(typeKey)??0)+Number(line.quantity));
        if(itemUsed.get(typeKey)!>available)
          throw Object.assign(new Error("An item no longer has enough available quantity to restore"),{httpStatus:409});
      }
    }
    await tx.outwardDocument.updateMany({where:{organisationId,id:{in:group.documents.map(d=>d.id)}},data:{deletedAt:null}});
    for(const document of group.documents){
      if(document.documentType==="SUPPLIER_INVOICE"&&document.brokerId&&document.brokeragePayer==="COMPANY"&&Number(document.brokerageAmount)>0){
        await addLedgerEntry(tx,organisationId,document.brokerId,document.id,"ACCRUAL",
          document.documentDate,decimal(document.brokerageAmount),req.user!.id);
      }
    }
    return group.documents.map(document=>document.id);
  }).catch((error:any)=>{
    if(error.httpStatus){res.status(error.httpStatus).json({detail:error.message});return null;}
    throw error;
  });
  if(!ids)return;
  const documents=await prisma.outwardDocument.findMany({where:{organisationId,id:{in:ids}}});
  const byId=new Map(documents.map(document=>[document.id,document] as const));
  const ordered=ids.map(documentId=>byId.get(documentId)).filter(Boolean);
  res.json(await outwardDocumentsOut(ordered,organisationId));
});
