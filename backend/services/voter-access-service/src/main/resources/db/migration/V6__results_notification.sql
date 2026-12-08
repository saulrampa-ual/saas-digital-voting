-- D-72 (tutor meeting 04/12/2026): «the result is published» email to everybody in the roll, after the tally.
ALTER TABLE notifications DROP CONSTRAINT ck_notifications_type;
ALTER TABLE notifications ADD CONSTRAINT ck_notifications_type
    CHECK (type IN ('INVITATION', 'REMINDER', 'CLOSING', 'LINK_REQUEST', 'RESULTS'));
