-- M03 published read models for the equipment summary (M13): the classification tree, and the asset overview with the
-- classification id, so a report can roll equipment up a category and its sub-categories (e.g. Surface search radar > FAR 2127).
CREATE VIEW ast_v_classification AS
SELECT id AS classification_id, code, name, kind, parent_id, status
FROM ast_classification
WHERE deleted_at IS NULL;

DROP VIEW ast_v_asset_overview;
CREATE VIEW ast_v_asset_overview AS
SELECT a.id AS asset_id, a.asset_tag, a.name, a.serial_number, a.manufacturer, a.model,
       a.home_scope_id AS home_ship_id, k.code AS classification_code, k.name AS classification_name,
       c.position_id, p.position_tag, p.name AS position_name, p.home_scope_id AS ship_id,
       c.location_id, c.custody_party_kind, c.custody_party_id, c.asset_status, c.installed_since,
       a.classification_id
FROM ast_asset a
LEFT JOIN ast_asset_current c ON c.asset_id = a.id
LEFT JOIN ast_position p ON p.id = c.position_id
LEFT JOIN ast_classification k ON k.id = a.classification_id
WHERE a.deleted_at IS NULL;
