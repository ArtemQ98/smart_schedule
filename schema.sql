CREATE TABLE IF NOT EXISTS accounts(login text PRIMARY KEY, hash text NOT NULL, role text NOT NULL CHECK(role IN ('admin','office')), active boolean NOT NULL DEFAULT true);
CREATE TABLE IF NOT EXISTS sessions(token text PRIMARY KEY, login text REFERENCES accounts ON DELETE CASCADE, expires timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS revision(id int PRIMARY KEY CHECK(id=1), n bigint NOT NULL);
CREATE TABLE IF NOT EXISTS catalog(id text PRIMARY KEY, kind text NOT NULL, data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS schedules(week date PRIMARY KEY, data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS confirmed(id text PRIMARY KEY, week date REFERENCES schedules, lesson jsonb NOT NULL, actor text REFERENCES accounts, created timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS occupied(week date REFERENCES schedules, version int, day int, slot int, resource text, PRIMARY KEY(week,version,day,slot,resource));

-- Migrate legacy specialty names once, keeping the IDs referenced by groups.
WITH original(code, title) AS (VALUES
    ('080209', 'Монтаж, наладка и эксплуатация электрооборудования промышленных и гражданских зданий'),
    ('100205', 'Обеспечение информационной безопасности автоматизированных систем'),
    ('150209', 'Аддитивные технологии'),
    ('150204', 'Специальные машины и устройства'),
    ('230201', 'Организация перевозок и управление на транспорте'),
    ('400204', 'Юриспруденция'),
    ('380206', 'Финансы'),
    ('090207', 'Информационные системы и программирование'),
    ('090201', 'Компьютерные системы и комплексы'),
    ('150216', 'Технология машиностроения')
), migrated AS (
 UPDATE catalog c SET data=c.data || jsonb_build_object('Code',original.code,'Name',original.title)
 FROM original
 WHERE c.kind='specialties' AND NOT (c.data ? 'Code') AND c.data->>'Name'=original.code
 RETURNING c.id
)
UPDATE revision SET n=n+1 WHERE EXISTS (SELECT FROM migrated);

CREATE UNIQUE INDEX IF NOT EXISTS specialty_code_unique
 ON catalog ((data->>'Code')) WHERE kind='specialties' AND data->>'Code'<>'';

-- Extract the letter without changing existing names or group identifiers.
WITH migrated AS (
 UPDATE catalog SET data=data || jsonb_build_object('Letter',
   lower(substring(data->>'Name' from '^[0-9]+([а-яА-ЯёЁa-zA-Z]?)-[0-9]{6}$')))
 WHERE kind='groups' AND NOT (data ? 'Letter')
 AND data->>'Name' ~ '^[0-9]+[а-яА-ЯёЁa-zA-Z]?-[0-9]{6}$'
 RETURNING id
)
UPDATE revision SET n=n+1 WHERE EXISTS (SELECT FROM migrated);
