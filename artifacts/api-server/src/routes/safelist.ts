import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { safelistEntriesTable } from "@workspace/db/schema";
import { eq, sql } from "drizzle-orm";
import {
  AddToSafelistBody,
  DeleteSafelistEntryParams,
} from "@workspace/api-zod";
import { writeAuditLog } from "../lib/auditLogger";
import { invalidateSafelistCache } from "../lib/safelistChecker";

const router: IRouter = Router();

router.get("/safelist", async (req, res) => {
  try {
    const [entries, countResult] = await Promise.all([
      db.select().from(safelistEntriesTable),
      db.select({ count: sql<number>`count(*)` }).from(safelistEntriesTable),
    ]);

    res.json({
      entries: entries.map(formatEntry),
      total: Number(countResult[0]?.count ?? 0),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to list safelist");
    res.status(500).json({ error: "internal_error", message: String(err) });
  }
});

router.post("/safelist", async (req, res) => {
  try {
    const body = AddToSafelistBody.parse(req.body);

    const [created] = await db
      .insert(safelistEntriesTable)
      .values({
        value: body.value,
        type: body.type,
        description: body.description,
        addedBy: body.addedBy ?? "operator",
      })
      .returning();

    invalidateSafelistCache();

    await writeAuditLog({
      action: "SAFELIST_ADD",
      actor: body.addedBy ?? "operator",
      targetType: "safelist_entry",
      targetValue: body.value,
      details: `Type: ${body.type}. Description: ${body.description}`,
      severity: "warning",
    });

    res.status(201).json(formatEntry(created));
  } catch (err) {
    req.log.error({ err }, "Failed to add safelist entry");
    res.status(400).json({ error: "validation_error", message: String(err) });
  }
});

router.delete("/safelist/:id", async (req, res) => {
  try {
    const { id } = DeleteSafelistEntryParams.parse({ id: Number(req.params.id) });
    const rows = await db
      .select()
      .from(safelistEntriesTable)
      .where(eq(safelistEntriesTable.id, id))
      .limit(1);

    if (rows.length === 0) {
      return res.status(404).json({ error: "not_found", message: "Entry not found" });
    }

    await db.delete(safelistEntriesTable).where(eq(safelistEntriesTable.id, id));
    invalidateSafelistCache();

    await writeAuditLog({
      action: "SAFELIST_REMOVE",
      actor: "operator",
      targetType: "safelist_entry",
      targetValue: rows[0].value,
      details: `Removed safelist entry #${id}`,
      severity: "warning",
    });

    res.status(204).send();
  } catch (err) {
    req.log.error({ err }, "Failed to delete safelist entry");
    res.status(500).json({ error: "internal_error", message: String(err) });
  }
});

function formatEntry(row: typeof safelistEntriesTable.$inferSelect) {
  return {
    id: row.id,
    value: row.value,
    type: row.type,
    description: row.description,
    addedBy: row.addedBy,
    createdAt: row.createdAt.toISOString(),
  };
}

export default router;
