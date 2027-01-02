import { Router, type Response } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../db/prisma";
import { requireAuth, requireRoles, type AuthenticatedUser } from "../middleware/auth";

export const mastersRouter = Router();
mastersRouter.use(requireAuth);

function routeParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

const optionalText = z.string().trim().max(1000).nullable().optional().transform(v => v || null);
const phoneField = z.string().trim().max(40).transform(v => v.replace(/[\s().-]/g, "")).refine(v => !v || /^\+[1-9]\d{7,14}$/.test(v), "Phone number must include the country code, for example +91 9876543210").nullable().optional().transform(v => v || null);
const statusSchema = z.object({ is_active: z.boolean() });
const partySchema = z.object({
  name: z.string().trim().min(1).max(200),
  phone: phoneField,
  address: optionalText,
  gst_number: z.string().trim().max(15).nullable().optional().transform(v => v || null)
});
const brokerSchema = z.object({
  name: z.string().trim().min(1).max(200),
  phone: phoneField,
  address: optionalText,
  default_brokerage_rate: z.coerce.number().min(0).max(100).default(2)
});
const factorySchema = z.object({
  name: z.string().trim().min(1).max(160),
  address: optionalText
});
const categorySchema = z.object({ name: z.string().trim().min(1).max(100) });
const itemSchema = z.object({
  name: z.string().trim().min(1).max(160),
  category_id: z.string().uuid(),
  description: optionalText,
  base_uom: z.enum(["PCS","MTR","KG","G","LTR","ML","CONE","SET","DOZEN","ROLL","BOX","PAIR","BUNDLE"]).default("PCS"),
  default_rate: z.coerce.number().min(0).max(999999999999.99).nullable().optional()
});
const legalEntitySchema = z.object({
  legal_name: z.string().trim().min(1).max(200),
  address: optionalText,
  mobile_number: z.string().trim().max(40).nullable().optional().transform(v => v || null),
  email: z.string().trim().email().max(254).nullable().optional().transform(v => v || null),
  bank_account_holder: z.string().trim().max(200).nullable().optional().transform(v => v || null),
  bank_name: z.string().trim().max(160).nullable().optional().transform(v => v || null),
  bank_branch: z.string().trim().max(120).nullable().optional().transform(v => v || null),
  bank_account_number: z.string().trim().max(80).nullable().optional().transform(v => v || null),
  bank_ifsc: z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/).nullable().optional().or(z.literal("").transform(() => null)),
  pan: z.string().trim().toUpperCase().regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/),
  gstin: z.string().trim().toUpperCase().regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/).nullable().optional().or(z.literal("").transform(() => null)),
  entity_type: z.string().trim().min(1).max(80),
  status: z.enum(["ACTIVE","INACTIVE"]).default("ACTIVE")
}).superRefine((v, ctx) => {
  if (v.gstin && v.gstin.slice(2,12) !== v.pan) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["gstin"], message: "GSTIN must contain the legal entity's PAN" });
  }
});
const rateSchema = z.object({
  agreed_rate: z.coerce.number().min(0).max(999999999999.99),
  effective_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  is_active: z.boolean().default(true)
});

function parseBody<S extends z.ZodTypeAny>(schema: S, body: unknown, res: Response): z.output<S> | null {
  const result = schema.safeParse(body);
  if (!result.success) {
    res.status(422).json({ detail: result.error.issues.map(issue => ({
      loc: ["body", ...issue.path], msg: issue.message, type: issue.code
    })) });
    return null;
  }
  return result.data;
}

function invalidId(id: string, res: Response): boolean {
  if (!z.string().uuid().safeParse(id).success) {
    res.status(422).json({ detail: "Invalid identifier" });
    return true;
  }
  return false;
}

function dbConflict(error: unknown, res: Response, duplicateMessage: string) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      res.status(409).json({ detail: duplicateMessage });
      return true;
    }
    if (error.code === "P2003" || error.code === "P2014") {
      res.status(409).json({ detail: "This record is used by existing records and cannot be deleted or changed." });
      return true;
    }
  }
  return false;
}

async function hasReference(table: string, column: string, id: string): Promise<boolean> {
  // table and column names are fixed internal constants at call sites, never request data.
  try {
    const rows = await prisma.$queryRawUnsafe<Array<{ id: string }>>(
      `SELECT id FROM ${table} WHERE ${column} = ? LIMIT 1`, id
    );
    return rows.length > 0;
  } catch (error: any) {
    // Later migration stages add receipt/outward/ledger tables. Until then,
    // absence of those tables means there cannot yet be referencing rows.
    if (error?.meta?.code === "1146" || error?.code === "ER_NO_SUCH_TABLE") return false;
    throw error;
  }
}

async function deleteOnlyWhenUnused(
  res: Response, id: string, checks: Array<[string, string]>, label: string
): Promise<boolean> {
  for (const [table, column] of checks) {
    if (await hasReference(table, column, id)) {
      res.status(409).json({ detail: `${label} is used by existing records and cannot be deleted. Deactivate it instead.` });
      return false;
    }
  }
  return true;
}

function activeFilter(query: unknown) {
  return String(query ?? "").toLowerCase() === "true";
}

function partyOut(p: any) {
  return { id:p.id, name:p.name, phone:p.phone, address:p.address, address_line:p.addressLine, city:p.city, state:p.state, pincode:p.pincode, gst_number:p.gstNumber, is_active:p.isActive };
}
function brokerOut(p: any) {
  return { id:p.id, name:p.name, phone:p.phone, address:p.address, address_line:p.addressLine, city:p.city, state:p.state, pincode:p.pincode,
    default_brokerage_rate:Number(p.defaultBrokerageRate), is_active:p.isActive };
}
function factoryOut(p: any) {
  return { id:p.id, name:p.name, address:p.address, address_line:p.addressLine, city:p.city, state:p.state, pincode:p.pincode, is_active:p.isActive };
}
function categoryOut(p: any) {
  return { id:p.id, name:p.name, is_active:p.isActive };
}
function itemOut(p: any) {
  return { id:p.id, parent_item_id:p.parentItemId, name:p.name, category_id:p.categoryId,
    category:p.category?.name ?? "", description:p.description, base_uom:p.baseUom,
    default_rate:p.defaultRate == null ? null : Number(p.defaultRate), is_active:p.isActive };
}
function legalEntityOut(p: any) {
  return {
    id:p.id, legal_name:p.legalName, address:p.address, address_line:p.addressLine, city:p.city, state:p.state, pincode:p.pincode, mobile_number:p.mobileNumber, email:p.email,
    bank_account_holder:p.bankAccountHolder, bank_name:p.bankName, bank_branch:p.bankBranch,
    bank_account_number:p.bankAccountNumber, bank_ifsc:p.bankIfsc, pan:p.pan, gstin:p.gstin,
    entity_type:p.entityType, status:p.status
  };
}
function partyRateOut(p: any) {
  return { id:p.id, party_id:p.partyId, item_id:p.itemId, agreed_rate:Number(p.agreedRate),
    effective_from:p.effectiveFrom.toISOString().slice(0,10), is_active:p.isActive };
}
const orgId = (user: AuthenticatedUser) => user.organisationId;

// Parties
mastersRouter.get("/parties", async (req, res) => {
  const rows = await prisma.party.findMany({
    where: { organisationId: orgId(req.user!), ...(activeFilter(req.query.include_inactive) ? {} : { isActive: true }) },
    orderBy: { name: "asc" }
  });
  res.json(rows.map(partyOut));
});
mastersRouter.post("/parties", async (req, res) => {
  const body = parseBody(partySchema, req.body, res); if (!body) return;
  try {
    const row = await prisma.party.create({ data: {
      organisationId: orgId(req.user!), name: body.name, phone: body.phone,
      addressLine:body.address_line, city:body.city, state:body.state, pincode:body.pincode, gstNumber: body.gst_number
    }});
    res.status(201).json(partyOut(row));
  } catch (e) { if (!dbConflict(e,res,"Party name already exists")) throw e; }
});
mastersRouter.patch("/parties/:party_id", requireRoles("admin"), async (req, res) => {
  if (invalidId(routeParam(routeParam(req.params.party_id)),res)) return;
  const body = parseBody(partySchema, req.body, res); if (!body) return;
  try {
    const result = await prisma.party.updateMany({
      where: { id:routeParam(routeParam(req.params.party_id)), organisationId:orgId(req.user!) },
      data: { name:body.name, phone:body.phone, addressLine:body.address_line, city:body.city, state:body.state, pincode:body.pincode, gstNumber:body.gst_number }
    });
    if (!result.count) { res.status(404).json({detail:"Party not found"}); return; }
    res.json(partyOut(await prisma.party.findFirstOrThrow({where:{id:routeParam(routeParam(req.params.party_id)), organisationId:orgId(req.user!)}})));
  } catch (e) { if (!dbConflict(e,res,"Party name already exists")) throw e; }
});
mastersRouter.patch("/parties/:party_id/status", requireRoles("admin"), async (req,res) => {
  if (invalidId(routeParam(routeParam(req.params.party_id)),res)) return;
  const body=parseBody(statusSchema,req.body,res); if(!body)return;
  const result=await prisma.party.updateMany({where:{id:routeParam(routeParam(req.params.party_id)),organisationId:orgId(req.user!)},data:{isActive:body.is_active}});
  if(!result.count){res.status(404).json({detail:"Party not found"});return;}
  res.json(partyOut(await prisma.party.findFirstOrThrow({where:{id:routeParam(routeParam(req.params.party_id)),organisationId:orgId(req.user!)}})));
});
mastersRouter.delete("/parties/:party_id", requireRoles("admin"), async(req,res)=>{
  const id=routeParam(routeParam(req.params.party_id));if(invalidId(id,res))return;
  if(!await prisma.party.findFirst({where:{id,organisationId:orgId(req.user!)}})){res.status(404).json({detail:"Party not found"});return;}
  if(!await deleteOnlyWhenUnused(res,id,[["inward_receipts","party_id"],["outward_documents","party_id"],["party_item_rates","party_id"]],"Party"))return;
  await prisma.party.delete({where:{id}});res.status(204).end();
});

// Brokers
mastersRouter.get("/brokers", async(req,res)=>{
  const rows=await prisma.broker.findMany({where:{organisationId:orgId(req.user!),...(activeFilter(req.query.include_inactive)?{}:{isActive:true})},orderBy:{name:"asc"}});
  res.json(rows.map(brokerOut));
});
mastersRouter.post("/brokers", async(req,res)=>{
  const body=parseBody(brokerSchema,req.body,res);if(!body)return;
  try{
    const row=await prisma.broker.create({data:{organisationId:orgId(req.user!),name:body.name,phone:body.phone,addressLine:body.address_line,city:body.city,state:body.state,pincode:body.pincode,defaultBrokerageRate:body.default_brokerage_rate}});
    res.status(201).json(brokerOut(row));
  }catch(e){if(!dbConflict(e,res,"Broker name already exists"))throw e;}
});
mastersRouter.patch("/brokers/:broker_id",requireRoles("admin"),async(req,res)=>{
  const id=routeParam(routeParam(req.params.broker_id));if(invalidId(id,res))return;
  const body=parseBody(brokerSchema,req.body,res);if(!body)return;
  try{
    const r=await prisma.broker.updateMany({where:{id,organisationId:orgId(req.user!)},data:{name:body.name,phone:body.phone,addressLine:body.address_line,city:body.city,state:body.state,pincode:body.pincode,defaultBrokerageRate:body.default_brokerage_rate}});
    if(!r.count){res.status(404).json({detail:"Broker not found"});return;}
    res.json(brokerOut(await prisma.broker.findFirstOrThrow({where:{id,organisationId:orgId(req.user!)}})));
  }catch(e){if(!dbConflict(e,res,"Broker name already exists"))throw e;}
});
mastersRouter.patch("/brokers/:broker_id/status",requireRoles("admin"),async(req,res)=>{
  const id=routeParam(routeParam(req.params.broker_id));if(invalidId(id,res))return;
  const body=parseBody(statusSchema,req.body,res);if(!body)return;
  const r=await prisma.broker.updateMany({where:{id,organisationId:orgId(req.user!)},data:{isActive:body.is_active}});
  if(!r.count){res.status(404).json({detail:"Broker not found"});return;}
  res.json(brokerOut(await prisma.broker.findFirstOrThrow({where:{id,organisationId:orgId(req.user!)}})));
});
mastersRouter.delete("/brokers/:broker_id",requireRoles("admin"),async(req,res)=>{
  const id=routeParam(routeParam(req.params.broker_id));if(invalidId(id,res))return;
  if(!await prisma.broker.findFirst({where:{id,organisationId:orgId(req.user!)}})){res.status(404).json({detail:"Broker not found"});return;}
  if(!await deleteOnlyWhenUnused(res,id,[["outward_documents","broker_id"],["broker_ledger_entries","broker_id"]],"Broker"))return;
  await prisma.broker.delete({where:{id}});res.status(204).end();
});

// Factories
mastersRouter.get("/factories",async(req,res)=>{
  const rows=await prisma.factory.findMany({where:{organisationId:orgId(req.user!),...(activeFilter(req.query.include_inactive)?{}:{isActive:true})},orderBy:{name:"asc"}});
  res.json(rows.map(factoryOut));
});
mastersRouter.post("/factories",async(req,res)=>{
  const body=parseBody(factorySchema,req.body,res);if(!body)return;
  try{const row=await prisma.factory.create({data:{organisationId:orgId(req.user!),name:body.name,addressLine:body.address_line,city:body.city,state:body.state,pincode:body.pincode}});res.status(201).json(factoryOut(row));}
  catch(e){if(!dbConflict(e,res,"Factory name already exists"))throw e;}
});
mastersRouter.patch("/factories/:factory_id",requireRoles("admin"),async(req,res)=>{
  const id=routeParam(routeParam(req.params.factory_id));if(invalidId(id,res))return;const body=parseBody(factorySchema,req.body,res);if(!body)return;
  try{const r=await prisma.factory.updateMany({where:{id,organisationId:orgId(req.user!)},data:{name:body.name,addressLine:body.address_line,city:body.city,state:body.state,pincode:body.pincode}});
    if(!r.count){res.status(404).json({detail:"Factory not found"});return;}
    res.json(factoryOut(await prisma.factory.findFirstOrThrow({where:{id,organisationId:orgId(req.user!)}})));
  }catch(e){if(!dbConflict(e,res,"Factory name already exists"))throw e;}
});
mastersRouter.patch("/factories/:factory_id/status",requireRoles("admin"),async(req,res)=>{
  const id=routeParam(routeParam(req.params.factory_id));if(invalidId(id,res))return;const body=parseBody(statusSchema,req.body,res);if(!body)return;
  const r=await prisma.factory.updateMany({where:{id,organisationId:orgId(req.user!)},data:{isActive:body.is_active}});
  if(!r.count){res.status(404).json({detail:"Factory not found"});return;}
  res.json(factoryOut(await prisma.factory.findFirstOrThrow({where:{id,organisationId:orgId(req.user!)}})));
});
mastersRouter.delete("/factories/:factory_id",requireRoles("admin"),async(req,res)=>{
  const id=routeParam(routeParam(req.params.factory_id));if(invalidId(id,res))return;
  if(!await prisma.factory.findFirst({where:{id,organisationId:orgId(req.user!)}})){res.status(404).json({detail:"Factory not found"});return;}
  if(!await deleteOnlyWhenUnused(res,id,[["inward_receipts","factory_id"]],"Factory"))return;
  await prisma.factory.delete({where:{id}});res.status(204).end();
});

// Item categories
mastersRouter.get("/item-categories",async(req,res)=>{
  const rows=await prisma.itemCategory.findMany({where:{organisationId:orgId(req.user!),...(activeFilter(req.query.include_inactive)?{}:{isActive:true})},orderBy:{name:"asc"}});
  res.json(rows.map(categoryOut));
});
mastersRouter.post("/item-categories",requireRoles("admin"),async(req,res)=>{
  const body=parseBody(categorySchema,req.body,res);if(!body)return;
  try{const row=await prisma.itemCategory.create({data:{organisationId:orgId(req.user!),name:body.name}});res.status(201).json(categoryOut(row));}
  catch(e){if(!dbConflict(e,res,"Item category name already exists"))throw e;}
});
mastersRouter.patch("/item-categories/:category_id",requireRoles("admin"),async(req,res)=>{
  const id=routeParam(routeParam(req.params.category_id));if(invalidId(id,res))return;const body=parseBody(categorySchema,req.body,res);if(!body)return;
  try{const r=await prisma.itemCategory.updateMany({where:{id,organisationId:orgId(req.user!)},data:{name:body.name}});
    if(!r.count){res.status(404).json({detail:"Item category not found"});return;}
    res.json(categoryOut(await prisma.itemCategory.findFirstOrThrow({where:{id,organisationId:orgId(req.user!)}})));
  }catch(e){if(!dbConflict(e,res,"Item category name already exists"))throw e;}
});
mastersRouter.patch("/item-categories/:category_id/status",requireRoles("admin"),async(req,res)=>{
  const id=routeParam(routeParam(req.params.category_id));if(invalidId(id,res))return;const body=parseBody(statusSchema,req.body,res);if(!body)return;
  const r=await prisma.itemCategory.updateMany({where:{id,organisationId:orgId(req.user!)},data:{isActive:body.is_active}});
  if(!r.count){res.status(404).json({detail:"Item category not found"});return;}
  res.json(categoryOut(await prisma.itemCategory.findFirstOrThrow({where:{id,organisationId:orgId(req.user!)}})));
});
mastersRouter.delete("/item-categories/:category_id",requireRoles("admin"),async(req,res)=>{
  const id=routeParam(routeParam(req.params.category_id));if(invalidId(id,res))return;
  if(!await prisma.itemCategory.findFirst({where:{id,organisationId:orgId(req.user!)}})){res.status(404).json({detail:"Item category not found"});return;}
  if(!await deleteOnlyWhenUnused(res,id,[["items","category_id"]],"Item category"))return;
  await prisma.itemCategory.delete({where:{id}});res.status(204).end();
});

// Items
mastersRouter.get("/items",async(req,res)=>{
  const rows=await prisma.item.findMany({where:{organisationId:orgId(req.user!),...(activeFilter(req.query.include_inactive)?{}:{isActive:true})},include:{category:true},orderBy:{name:"asc"}});
  res.json(rows.map(itemOut));
});
mastersRouter.post("/items",requireRoles("admin"),async(req,res)=>{
  const body=parseBody(itemSchema,req.body,res);if(!body)return;
  const category=await prisma.itemCategory.findFirst({where:{id:body.category_id,organisationId:orgId(req.user!),isActive:true}});
  if(!category){res.status(422).json({detail:"Select an active item category"});return;}
  try{const row=await prisma.item.create({data:{organisationId:orgId(req.user!),name:body.name,categoryId:body.category_id,description:body.description,baseUom:body.base_uom,defaultRate:body.default_rate},include:{category:true}});
    res.status(201).json(itemOut(row));
  }catch(e){if(!dbConflict(e,res,"Item name already exists"))throw e;}
});
mastersRouter.patch("/items/:item_id",requireRoles("admin"),async(req,res)=>{
  const id=routeParam(routeParam(req.params.item_id));if(invalidId(id,res))return;const body=parseBody(itemSchema,req.body,res);if(!body)return;
  const category=await prisma.itemCategory.findFirst({where:{id:body.category_id,organisationId:orgId(req.user!),isActive:true}});
  if(!category){res.status(422).json({detail:"Select an active item category"});return;}
  try{const r=await prisma.item.updateMany({where:{id,organisationId:orgId(req.user!)},data:{name:body.name,categoryId:body.category_id,description:body.description,baseUom:body.base_uom,defaultRate:body.default_rate}});
    if(!r.count){res.status(404).json({detail:"Item not found"});return;}
    res.json(itemOut(await prisma.item.findFirstOrThrow({where:{id,organisationId:orgId(req.user!)},include:{category:true}})));
  }catch(e){if(!dbConflict(e,res,"Item name already exists"))throw e;}
});
mastersRouter.patch("/items/:item_id/status",requireRoles("admin"),async(req,res)=>{
  const id=routeParam(routeParam(req.params.item_id));if(invalidId(id,res))return;const body=parseBody(statusSchema,req.body,res);if(!body)return;
  const r=await prisma.item.updateMany({where:{id,organisationId:orgId(req.user!)},data:{isActive:body.is_active}});
  if(!r.count){res.status(404).json({detail:"Item not found"});return;}
  res.json(itemOut(await prisma.item.findFirstOrThrow({where:{id,organisationId:orgId(req.user!)},include:{category:true}})));
});
mastersRouter.delete("/items/:item_id",requireRoles("admin"),async(req,res)=>{
  const id=routeParam(routeParam(req.params.item_id));if(invalidId(id,res))return;
  if(!await prisma.item.findFirst({where:{id,organisationId:orgId(req.user!)}})){res.status(404).json({detail:"Item not found"});return;}
  if(!await deleteOnlyWhenUnused(res,id,[["items","parent_item_id"],["inward_receipt_lines","item_id"],["inward_receipt_item_details","item_id"],["outward_document_lines","item_id"],["party_item_rates","item_id"]],"Item"))return;
  await prisma.item.delete({where:{id}});res.status(204).end();
});

// Legal entities
mastersRouter.get("/legal-entities",async(req,res)=>{
  const rows=await prisma.legalEntity.findMany({where:{organisationId:orgId(req.user!)},orderBy:{legalName:"asc"}});
  res.json(rows.map(legalEntityOut));
});
mastersRouter.post("/legal-entities",requireRoles("admin"),async(req,res)=>{
  const body=parseBody(legalEntitySchema,req.body,res);if(!body)return;
  try{const row=await prisma.legalEntity.create({data:{
    organisationId:orgId(req.user!),legalName:body.legal_name,addressLine:body.address_line,city:body.city,state:body.state,pincode:body.pincode,mobileNumber:body.mobile_number,email:body.email,
    bankAccountHolder:body.bank_account_holder,bankName:body.bank_name,bankBranch:body.bank_branch,bankAccountNumber:body.bank_account_number,
    bankIfsc:body.bank_ifsc||null,pan:body.pan,gstin:body.gstin||null,entityType:body.entity_type,status:body.status
  }});res.status(201).json(legalEntityOut(row));}
  catch(e){if(!dbConflict(e,res,"PAN or GSTIN already exists for this organisation"))throw e;}
});
mastersRouter.patch("/legal-entities/:entity_id",requireRoles("admin"),async(req,res)=>{
  const id=routeParam(routeParam(req.params.entity_id));if(invalidId(id,res))return;const body=parseBody(legalEntitySchema,req.body,res);if(!body)return;
  try{const r=await prisma.legalEntity.updateMany({where:{id,organisationId:orgId(req.user!)},data:{
    legalName:body.legal_name,addressLine:body.address_line,city:body.city,state:body.state,pincode:body.pincode,mobileNumber:body.mobile_number,email:body.email,
    bankAccountHolder:body.bank_account_holder,bankName:body.bank_name,bankBranch:body.bank_branch,bankAccountNumber:body.bank_account_number,
    bankIfsc:body.bank_ifsc||null,pan:body.pan,gstin:body.gstin||null,entityType:body.entity_type,status:body.status
  }});
  if(!r.count){res.status(404).json({detail:"Legal entity not found"});return;}
  res.json(legalEntityOut(await prisma.legalEntity.findFirstOrThrow({where:{id,organisationId:orgId(req.user!)}})));
  }catch(e){if(!dbConflict(e,res,"PAN or GSTIN already exists for this organisation"))throw e;}
});
mastersRouter.patch("/legal-entities/:entity_id/status",requireRoles("admin"),async(req,res)=>{
  const id=routeParam(routeParam(req.params.entity_id));if(invalidId(id,res))return;const body=parseBody(statusSchema,req.body,res);if(!body)return;
  const r=await prisma.legalEntity.updateMany({where:{id,organisationId:orgId(req.user!)},data:{status:body.is_active?"ACTIVE":"INACTIVE"}});
  if(!r.count){res.status(404).json({detail:"Legal entity not found"});return;}
  res.json(legalEntityOut(await prisma.legalEntity.findFirstOrThrow({where:{id,organisationId:orgId(req.user!)}})));
});
mastersRouter.delete("/legal-entities/:entity_id",requireRoles("admin"),async(req,res)=>{
  const id=routeParam(routeParam(req.params.entity_id));if(invalidId(id,res))return;
  if(!await prisma.legalEntity.findFirst({where:{id,organisationId:orgId(req.user!)}})){res.status(404).json({detail:"Legal entity not found"});return;}
  if(!await deleteOnlyWhenUnused(res,id,[["outward_documents","entity_id"]],"Legal entity"))return;
  await prisma.legalEntity.delete({where:{id}});res.status(204).end();
});

// Agreed party/item rates
mastersRouter.get("/party-item-rates",async(req,res)=>{
  const partyId=typeof req.query.party_id==="string"?req.query.party_id:undefined;
  if(partyId && invalidId(partyId,res))return;
  const rows=await prisma.partyItemRate.findMany({where:{organisationId:orgId(req.user!),...(partyId?{partyId}:{})},orderBy:[{partyId:"asc"},{itemId:"asc"}]});
  res.json(rows.map(partyRateOut));
});
mastersRouter.put("/parties/:party_id/item-rates/:item_id",requireRoles("admin"),async(req,res)=>{
  const partyId=routeParam(routeParam(req.params.party_id)),itemId=routeParam(routeParam(req.params.item_id));
  if(invalidId(partyId,res)||invalidId(itemId,res))return;
  const body=parseBody(rateSchema,req.body,res);if(!body)return;
  const [party,item]=await Promise.all([
    prisma.party.findFirst({where:{id:partyId,organisationId:orgId(req.user!),isActive:true}}),
    prisma.item.findFirst({where:{id:itemId,organisationId:orgId(req.user!),isActive:true}})
  ]);
  if(!party||!item){res.status(422).json({detail:"Select a valid active party and item"});return;}
  const row=await prisma.partyItemRate.upsert({
    where:{organisationId_partyId_itemId:{organisationId:orgId(req.user!),partyId,itemId}},
    create:{organisationId:orgId(req.user!),partyId,itemId,agreedRate:body.agreed_rate,effectiveFrom:new Date(`${body.effective_from}T00:00:00.000Z`),isActive:body.is_active},
    update:{agreedRate:body.agreed_rate,effectiveFrom:new Date(`${body.effective_from}T00:00:00.000Z`),isActive:body.is_active}
  });
  res.json(partyRateOut(row));
});
