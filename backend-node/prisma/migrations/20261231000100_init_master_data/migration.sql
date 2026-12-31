-- Initial V2 MySQL schema for identity and master-data domains.
-- Use InnoDB and utf8mb4. MySQL's default case-insensitive collation preserves
-- V1's case-insensitive category-name uniqueness behaviour.
CREATE TABLE organisations (
  id CHAR(36) NOT NULL,
  name VARCHAR(160) NOT NULL,
  slug VARCHAR(80) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_organisations_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;

CREATE TABLE users (
  id CHAR(36) NOT NULL,
  organisation_id CHAR(36) NOT NULL,
  email VARCHAR(254) NOT NULL,
  display_name VARCHAR(160) NOT NULL,
  password_hash VARCHAR(512) NOT NULL,
  role VARCHAR(20) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_org_email (organisation_id, email),
  UNIQUE KEY uq_users_org_id (organisation_id, id),
  CONSTRAINT fk_users_org FOREIGN KEY (organisation_id) REFERENCES organisations(id) ON DELETE RESTRICT,
  CONSTRAINT ck_users_role CHECK (role IN ('admin','inventory','staff'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;

CREATE TABLE brokers (
  id CHAR(36) NOT NULL,
  organisation_id CHAR(36) NOT NULL,
  name VARCHAR(200) NOT NULL,
  phone VARCHAR(40) NULL,
  address TEXT NULL,
  default_brokerage_rate DECIMAL(5,2) NOT NULL DEFAULT 2.00,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_brokers_org_id (organisation_id,id),
  UNIQUE KEY uq_brokers_org_name (organisation_id,name),
  CONSTRAINT fk_brokers_org FOREIGN KEY (organisation_id) REFERENCES organisations(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;

CREATE TABLE parties (
  id CHAR(36) NOT NULL,
  organisation_id CHAR(36) NOT NULL,
  name VARCHAR(200) NOT NULL,
  phone VARCHAR(40) NULL,
  email VARCHAR(254) NULL,
  address TEXT NULL,
  gst_number VARCHAR(15) NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_parties_org_id (organisation_id,id),
  UNIQUE KEY uq_parties_org_name (organisation_id,name),
  CONSTRAINT fk_parties_org FOREIGN KEY (organisation_id) REFERENCES organisations(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;

CREATE TABLE factories (
  id CHAR(36) NOT NULL,
  organisation_id CHAR(36) NOT NULL,
  name VARCHAR(160) NOT NULL,
  address TEXT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_factories_org_id (organisation_id,id),
  UNIQUE KEY uq_factories_org_name (organisation_id,name),
  CONSTRAINT fk_factories_org FOREIGN KEY (organisation_id) REFERENCES organisations(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;

CREATE TABLE item_categories (
  id CHAR(36) NOT NULL,
  organisation_id CHAR(36) NOT NULL,
  name VARCHAR(100) NOT NULL,
  name_lower VARCHAR(100) GENERATED ALWAYS AS (LOWER(name)) STORED,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_item_categories_org_id (organisation_id,id),
  UNIQUE KEY uq_item_categories_org_name (organisation_id,name),
  UNIQUE KEY uq_item_categories_org_name_lower (organisation_id,name_lower),
  CONSTRAINT fk_item_categories_org FOREIGN KEY (organisation_id) REFERENCES organisations(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;

CREATE TABLE items (
  id CHAR(36) NOT NULL,
  organisation_id CHAR(36) NOT NULL,
  parent_item_id CHAR(36) NULL,
  name VARCHAR(160) NOT NULL,
  category_id CHAR(36) NOT NULL,
  description TEXT NULL,
  base_uom VARCHAR(20) NOT NULL DEFAULT 'PCS',
  default_rate DECIMAL(14,2) NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_items_org_id (organisation_id,id),
  UNIQUE KEY uq_items_org_name (organisation_id,name),
  KEY ix_items_org_category (organisation_id,category_id),
  KEY ix_items_org_parent (organisation_id,parent_item_id),
  CONSTRAINT fk_items_org FOREIGN KEY (organisation_id) REFERENCES organisations(id) ON DELETE RESTRICT,
  CONSTRAINT fk_items_category FOREIGN KEY (organisation_id,category_id) REFERENCES item_categories(organisation_id,id) ON DELETE RESTRICT,
  CONSTRAINT fk_items_parent FOREIGN KEY (organisation_id,parent_item_id) REFERENCES items(organisation_id,id) ON DELETE RESTRICT,
  CONSTRAINT ck_items_default_rate_non_negative CHECK (default_rate IS NULL OR default_rate >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;

CREATE TABLE legal_entities (
  id CHAR(36) NOT NULL,
  organisation_id CHAR(36) NOT NULL,
  legal_name VARCHAR(200) NOT NULL,
  address TEXT NULL,
  mobile_number VARCHAR(40) NULL,
  email VARCHAR(254) NULL,
  bank_account_holder VARCHAR(200) NULL,
  bank_name VARCHAR(160) NULL,
  bank_branch VARCHAR(120) NULL,
  bank_account_number VARCHAR(80) NULL,
  bank_ifsc VARCHAR(11) NULL,
  pan VARCHAR(10) NOT NULL,
  gstin VARCHAR(15) NULL,
  entity_type VARCHAR(80) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_legal_entities_org_id (organisation_id,id),
  UNIQUE KEY uq_legal_entities_org_pan (organisation_id,pan),
  UNIQUE KEY uq_legal_entities_org_gstin (organisation_id,gstin),
  CONSTRAINT fk_legal_entities_org FOREIGN KEY (organisation_id) REFERENCES organisations(id) ON DELETE RESTRICT,
  CONSTRAINT ck_legal_entities_status CHECK (status IN ('ACTIVE','INACTIVE'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;

CREATE TABLE party_item_rates (
  id CHAR(36) NOT NULL,
  organisation_id CHAR(36) NOT NULL,
  party_id CHAR(36) NOT NULL,
  item_id CHAR(36) NOT NULL,
  agreed_rate DECIMAL(14,2) NOT NULL,
  effective_from DATE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_party_item_rates_org_id (organisation_id,id),
  UNIQUE KEY uq_party_item_rates_party_item (organisation_id,party_id,item_id),
  KEY ix_party_item_rates_org_party (organisation_id,party_id),
  KEY ix_party_item_rates_org_item (organisation_id,item_id),
  CONSTRAINT fk_party_item_rates_org FOREIGN KEY (organisation_id) REFERENCES organisations(id) ON DELETE RESTRICT,
  CONSTRAINT fk_party_item_rates_party FOREIGN KEY (organisation_id,party_id) REFERENCES parties(organisation_id,id) ON DELETE RESTRICT,
  CONSTRAINT fk_party_item_rates_item FOREIGN KEY (organisation_id,item_id) REFERENCES items(organisation_id,id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;
