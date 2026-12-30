-- Make text search over entities work
--
-- fts_entities had content='', a kind of table that gives back no ids and takes no
-- changes. No search could find anything, and changing or deleting an entity failed.
-- Every text in an entity is searchable now, such as a contact's name or a place.
DROP TRIGGER IF EXISTS entities_ai;
DROP TRIGGER IF EXISTS entities_au;
DROP TRIGGER IF EXISTS entities_ad;
DROP TABLE IF EXISTS fts_entities;

CREATE VIRTUAL TABLE fts_entities USING fts5(
    id UNINDEXED,
    type UNINDEXED,
    text,
    tokenize='porter'
);

CREATE TRIGGER entities_ai AFTER INSERT ON entities
BEGIN
    INSERT INTO fts_entities (id, type, text)
    SELECT NEW.id, NEW.type,
           COALESCE((SELECT group_concat(value, ' ') FROM json_tree(NEW.payload) WHERE type = 'text'), '')
           || ' ' || COALESCE(NEW.plugin_name, '')
           || ' ' || COALESCE(NEW.domain, '')
           || ' ' || COALESCE(NEW.metadata, '');
END;

CREATE TRIGGER entities_ad AFTER DELETE ON entities
BEGIN
    DELETE FROM fts_entities WHERE id = OLD.id;
END;

CREATE TRIGGER entities_au AFTER UPDATE ON entities
BEGIN
    DELETE FROM fts_entities WHERE id = OLD.id;
    INSERT INTO fts_entities (id, type, text)
    SELECT NEW.id, NEW.type,
           COALESCE((SELECT group_concat(value, ' ') FROM json_tree(NEW.payload) WHERE type = 'text'), '')
           || ' ' || COALESCE(NEW.plugin_name, '')
           || ' ' || COALESCE(NEW.domain, '')
           || ' ' || COALESCE(NEW.metadata, '');
END;

INSERT INTO fts_entities (id, type, text)
SELECT id, type,
       COALESCE((SELECT group_concat(value, ' ') FROM json_tree(entities.payload) WHERE type = 'text'), '')
       || ' ' || COALESCE(plugin_name, '')
       || ' ' || COALESCE(domain, '')
       || ' ' || COALESCE(metadata, '')
FROM entities;
