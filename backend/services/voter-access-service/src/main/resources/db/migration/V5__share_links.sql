-- IMP-91 (D-70): general link of a process to share by WhatsApp or similar. The voter writes their email and, if it
-- is in the roll, receives their personal link by email (notification LINK_REQUEST). share_id is random and is not
-- a credential: it only lets someone ask for an email to an address of the roll.
CREATE TABLE share_links (
    process_id BIGINT PRIMARY KEY REFERENCES process_snapshots (process_id),
    share_id VARCHAR(32) NOT NULL UNIQUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);

ALTER TABLE notifications DROP CONSTRAINT ck_notifications_type;
ALTER TABLE notifications ADD CONSTRAINT ck_notifications_type
    CHECK (type IN ('INVITATION', 'REMINDER', 'CLOSING', 'LINK_REQUEST'));

-- Lookup of the person by email inside one process (the roll keeps emails in lower case)
CREATE INDEX ix_roll_entries_process_email ON roll_entries (process_id, email);
