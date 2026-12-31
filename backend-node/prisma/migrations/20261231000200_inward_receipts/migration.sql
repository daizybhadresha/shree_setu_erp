-- Inward receipts, bale lines and optional item breakdowns.
CREATE TABLE inward_receipts (
  id CHAR(36) NOT NULL,
  organisation_id CHAR(36) NOT NULL,
  factory_id CHAR(36) NOT NULL,
  party_id CHAR(36) NULL,
  receipt_number VARCHAR(40) NOT NULL,
  receipt_date DATE NOT NULL,
  lr_number VARCHAR(100) NULL,
  lr_date DATE NULL,
  saree_description VARCHAR(500) NULL,
  challan_number VARCHAR(100) NULL,
  challan_date DATE NULL,
  total_item_quantity BIGINT NULL,
  notes TEXT NULL,
  created_by CHAR(36) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_inward_receipts_org_id (organisation_id,id),
  UNIQUE KEY uq_inward_receipts_org_number (organisation_id,receipt_number),
  KEY ix_receipts_org_date (organisation_id,receipt_date),
  CONSTRAINT fk_receipts_org FOREIGN KEY (organisation_id) REFERENCES organisations(id) ON DELETE RESTRICT,
  CONSTRAINT fk_receipts_factory FOREIGN KEY (organisation_id,factory_id) REFERENCES factories(organisation_id,id) ON DELETE RESTRICT,
  CONSTRAINT fk_receipts_party FOREIGN KEY (organisation_id,party_id) REFERENCES parties(organisation_id,id) ON DELETE RESTRICT,
  CONSTRAINT fk_receipts_user FOREIGN KEY (organisation_id,created_by) REFERENCES users(organisation_id,id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;

CREATE TABLE inward_receipt_lines (
  id CHAR(36) NOT NULL,
  organisation_id CHAR(36) NOT NULL,
  receipt_id CHAR(36) NOT NULL,
  item_id CHAR(36) NULL,
  bale_number VARCHAR(100) NOT NULL,
  quantity_received BIGINT NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_inward_receipt_lines_org_id (organisation_id,id),
  KEY ix_receipt_lines_org_item (organisation_id,item_id),
  KEY ix_receipt_lines_org_receipt_bale (organisation_id,receipt_id,bale_number),
  CONSTRAINT fk_receipt_lines_receipt FOREIGN KEY (organisation_id,receipt_id) REFERENCES inward_receipts(organisation_id,id) ON DELETE RESTRICT,
  CONSTRAINT fk_receipt_lines_item FOREIGN KEY (organisation_id,item_id) REFERENCES items(organisation_id,id) ON DELETE RESTRICT,
  CONSTRAINT ck_receipt_lines_quantity_positive CHECK (quantity_received > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;

CREATE TABLE inward_receipt_item_details (
  id CHAR(36) NOT NULL,
  organisation_id CHAR(36) NOT NULL,
  receipt_line_id CHAR(36) NOT NULL,
  item_id CHAR(36) NOT NULL,
  quantity BIGINT NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_receipt_item_details_org_id (organisation_id,id),
  KEY ix_receipt_item_details_org_receipt_line (organisation_id,receipt_line_id),
  CONSTRAINT fk_receipt_item_details_line FOREIGN KEY (organisation_id,receipt_line_id) REFERENCES inward_receipt_lines(organisation_id,id) ON DELETE RESTRICT,
  CONSTRAINT fk_receipt_item_details_item FOREIGN KEY (organisation_id,item_id) REFERENCES items(organisation_id,id) ON DELETE RESTRICT,
  CONSTRAINT fk_receipt_item_details_org FOREIGN KEY (organisation_id) REFERENCES organisations(id) ON DELETE RESTRICT,
  CONSTRAINT ck_receipt_item_details_quantity_positive CHECK (quantity > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;
