CREATE TABLE IF NOT EXISTS accounts(login text PRIMARY KEY, hash text NOT NULL, role text NOT NULL CHECK(role IN ('admin','office')), active boolean NOT NULL DEFAULT true);
CREATE TABLE IF NOT EXISTS sessions(token text PRIMARY KEY, login text NOT NULL REFERENCES accounts ON DELETE CASCADE, expires integer NOT NULL);
CREATE TABLE IF NOT EXISTS revision(id integer PRIMARY KEY CHECK(id=1), n integer NOT NULL);
CREATE TABLE IF NOT EXISTS catalog(id text PRIMARY KEY, kind text NOT NULL, data text NOT NULL CHECK(json_valid(data)));
CREATE TABLE IF NOT EXISTS schedules(week text PRIMARY KEY, data text NOT NULL CHECK(json_valid(data)));
CREATE TABLE IF NOT EXISTS confirmed(id text PRIMARY KEY, week text NOT NULL REFERENCES schedules, lesson text NOT NULL CHECK(json_valid(lesson)), actor text REFERENCES accounts, created text NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS occupied(week text NOT NULL REFERENCES schedules, version integer NOT NULL, day integer NOT NULL, slot integer NOT NULL, resource text NOT NULL, PRIMARY KEY(week,version,day,slot,resource));
CREATE UNIQUE INDEX IF NOT EXISTS specialty_code_unique
 ON catalog (json_extract(data,'$.Code')) WHERE kind='specialties' AND json_extract(data,'$.Code')<>'';
