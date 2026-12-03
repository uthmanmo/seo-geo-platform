import { randomBytes } from "node:crypto";
import pg, { type ClientConfig } from "pg";

export interface CapabilityReport {
  version: string;
  versionNum: number;
  encoding: string;
  collate: string;
  localeProvider: string;
  icuLocale: string | null;
  icuCollations: number;
  extensions: Record<string, string>;
  genRandomUuid: string;
  citextCaseInsensitive: boolean;
  rls: {
    relRowSecurity: boolean;
    relForceRowSecurity: boolean;
    appUserIsSuperuser: boolean;
    appUserOwnsTable: boolean;
    superuserSeesAll: number;
    noContextRows: number;
    ownRows: string[];
    crossUserInsertBlocked: boolean;
    crossUserUpdateCount: number;
    ownerWithoutContextRows: number;
  };
  setConfigAfterCommit: string;
  appendOnly: { updateError: string; deleteError: string };
  advisory: {
    first: boolean;
    secondWhileHeld: boolean;
    secondAfterRelease: boolean;
    xact: boolean;
  };
  arabic: {
    roundTripOk: boolean;
    charLengths: number[];
    expectedCharLengths: number[];
    diacriticsDistinct: boolean;
    defaultOrder: string[];
    defaultOrderAlefBeforeBa: boolean;
    codepointOrder: string[];
    expectedCodepointOrder: string[];
    sortedWords: string[];
    search: {
      diacriticsEqual: boolean;
      alefHamzaEqual: boolean;
      likePrefixIgnoresDiacritics: boolean;
      yaAlefMaksuraEqual: boolean;
      taMarbutaHaEqual: boolean;
    };
  };
}

// Expected results, taken from the embedded build and asserted against BOTH the embedded
// cluster and the CI container, so any difference in Arabic ordering or search shows up as a failure.
export const ARABIC_SORTED_EXPECTED = [
  "آمنة",
  "أحمد",
  "احمد",
  "ب",
  "بكر",
  "سارة",
  "علي",
  "عَلِي",
  "كتاب",
  "محمد",
  "مرحبا",
  "مرحباً",
  "ياسر",
];
export const ARABIC_SEARCH_EXPECTED = {
  diacriticsEqual: true,
  alefHamzaEqual: true,
  likePrefixIgnoresDiacritics: true,
  yaAlefMaksuraEqual: true,
  taMarbutaHaEqual: false,
};

export const ARABIC_SORT_INPUT = [
  "محمد",
  "أحمد",
  "احمد",
  "آمنة",
  "بكر",
  "ب",
  "كتاب",
  "مرحبا",
  "مرحباً",
  "ياسر",
  "سارة",
  "علي",
  "عَلِي",
];

const U1 = "11111111-1111-1111-1111-111111111111";
const U2 = "22222222-2222-2222-2222-222222222222";

async function open(config: ClientConfig): Promise<pg.Client> {
  const c = new pg.Client(config);
  await c.connect();
  return c;
}

const errMsg = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/**
 * Runs the same checks against any PostgreSQL cluster (embedded build or CI service container).
 * `admin` must be a superuser connection. Creates and drops its own database and roles.
 */
export async function checkCapabilities(admin: ClientConfig): Promise<CapabilityReport> {
  const id = randomBytes(4).toString("hex");
  const dbName = `cap_${id}`;
  const owner = `cap_owner_${id}`;
  const appUser = `cap_user_${id}`;
  const appPw = randomBytes(12).toString("hex");
  const root = await open({ ...admin, database: admin.database ?? "postgres" });
  const clients: pg.Client[] = [root];
  try {
    await root.query(`create database ${dbName}`);
    await root.query(`create role ${owner} nologin nosuperuser nobypassrls`);
    await root.query(
      `create role ${appUser} login password '${appPw}' nosuperuser nocreaterole nocreatedb nobypassrls`,
    );
    const su = await open({ ...admin, database: dbName });
    clients.push(su);

    const info = (
      await su.query<{
        version: string;
        num: string;
        enc: string;
        collate: string;
        prov: string;
        icu: string | null;
        n: number;
      }>(
        `select version() as version, current_setting('server_version_num') as num,
                pg_encoding_to_char(d.encoding) as enc, d.datcollate as collate, d.datlocprovider::text as prov,
                coalesce(to_jsonb(d)->>'datlocale', to_jsonb(d)->>'daticulocale') as icu,
                (select count(*)::int from pg_collation where collprovider = 'i') as n
           from pg_database d where d.datname = current_database()`,
      )
    ).rows[0];
    if (info === undefined) throw new Error("no database info");

    const ext = Object.fromEntries(
      (
        await su.query<{ name: string; default_version: string }>(
          "select name, default_version from pg_available_extensions where name in ('citext','pgcrypto','pg_trgm','uuid-ossp') order by name",
        )
      ).rows.map((r) => [r.name, r.default_version]),
    );
    const uuid =
      (await su.query<{ id: string }>("select gen_random_uuid()::text as id")).rows[0]?.id ?? "";
    await su.query("create extension if not exists citext");
    const ci =
      (await su.query<{ ok: boolean }>("select 'a'::citext = 'A'::citext as ok")).rows[0]?.ok ??
      false;

    // RLS: tables owned by `owner`, queried as `appUser` (non-superuser, not owner).
    await su.query(
      `grant usage, create on schema public to ${owner}; grant usage on schema public to ${appUser}`,
    );
    await su.query(`set role ${owner}`);
    await su.query(
      `create table notes (id uuid primary key default gen_random_uuid(), owner_id uuid not null, body text not null);
       alter table notes enable row level security;
       alter table notes force row level security;
       create policy notes_rw on notes for all
         using (owner_id = nullif(current_setting('app.user_id', true), '')::uuid)
         with check (owner_id = nullif(current_setting('app.user_id', true), '')::uuid);
       grant select, insert, update, delete on notes to ${appUser};
       create table ledger (id serial primary key, amount int not null);
       create function forbid_change() returns trigger language plpgsql as $$ begin raise exception 'ledger is append-only'; end $$;
       create trigger ledger_no_update before update or delete on ledger for each row execute function forbid_change();
       insert into ledger(amount) values (5);`,
    );
    await su.query("reset role");
    await su.query("insert into notes(owner_id, body) values ($1, 'u1'), ($2, 'u2')", [U1, U2]);
    const flags = (
      await su.query<{ rs: boolean; frs: boolean; owner: string }>(
        "select relrowsecurity as rs, relforcerowsecurity as frs, pg_get_userbyid(relowner) as owner from pg_class where relname = 'notes' and relnamespace = 'public'::regnamespace",
      )
    ).rows[0];
    const roleRow = (
      await su.query<{ rolsuper: boolean }>("select rolsuper from pg_roles where rolname = $1", [
        appUser,
      ])
    ).rows[0];
    const superSees =
      (await su.query<{ n: number }>("select count(*)::int as n from notes")).rows[0]?.n ?? -1;

    const app = await open({ ...admin, user: appUser, password: appPw, database: dbName });
    clients.push(app);
    const noContext =
      (await app.query<{ n: number }>("select count(*)::int as n from notes")).rows[0]?.n ?? -1;
    await app.query("begin");
    await app.query("select set_config('app.user_id', $1, true)", [U1]);
    const own = (
      await app.query<{ body: string }>("select body from notes order by body")
    ).rows.map((r) => r.body);
    let insertBlocked = false;
    try {
      await app.query("savepoint s");
      await app.query("insert into notes(owner_id, body) values ($1, 'forged')", [U2]);
    } catch (e) {
      insertBlocked = errMsg(e).includes("row-level security");
      await app.query("rollback to savepoint s");
    }
    const crossUpdate =
      (await app.query("update notes set body = 'x' where owner_id = $1", [U2])).rowCount ?? -1;
    await app.query("rollback");
    await app.query("begin");
    await app.query("select set_config('app.user_id', $1, true)", [U1]);
    await app.query("commit");
    const afterCommit =
      (await app.query<{ v: string | null }>("select current_setting('app.user_id', true) as v"))
        .rows[0]?.v ?? "";

    await su.query("begin");
    await su.query(`set local role ${owner}`);
    const ownerNoCtx =
      (await su.query<{ n: number }>("select count(*)::int as n from notes")).rows[0]?.n ?? -1;
    await su.query("rollback");

    let updateError = "";
    let deleteError = "";
    try {
      await su.query("update ledger set amount = 9");
    } catch (e) {
      updateError = errMsg(e);
    }
    try {
      await su.query("delete from ledger");
    } catch (e) {
      deleteError = errMsg(e);
    }

    const a = await open({ ...admin, database: dbName });
    const b = await open({ ...admin, database: dbName });
    clients.push(a, b);
    const lock = async (c: pg.Client): Promise<boolean> =>
      (await c.query<{ got: boolean }>("select pg_try_advisory_lock(42) as got")).rows[0]?.got ??
      false;
    const first = await lock(a);
    const secondHeld = await lock(b);
    await a.query("select pg_advisory_unlock(42)");
    const secondAfter = await lock(b);
    await b.query("select pg_advisory_unlock(42)");
    await b.query("begin");
    const xact =
      (await b.query<{ got: boolean }>("select pg_try_advisory_xact_lock(7) as got")).rows[0]
        ?.got ?? false;
    await b.query("commit");

    // Arabic text: stored in UTF8, compared and ordered correctly.
    const words = ["كتاب", "أحمد", "مرحباً"];
    await su.query("create table words (w text not null)");
    await su.query("insert into words(w) select unnest($1::text[])", [words]);
    const back = (await su.query<{ w: string }>("select w from words")).rows.map((r) => r.w).sort();
    const lengths = (
      await su.query<{ n: number }>(
        'select char_length(w)::int as n from words order by w collate "C"',
      )
    ).rows.map((r) => r.n);
    const expectedLengths = [...words].sort().map((w) => Array.from(w).length);
    const dia = (
      await su.query<{ distinct: boolean; l1: number; l2: number }>(
        "select ('كتب' <> 'كَتَب') as distinct, char_length('كتب')::int as l1, char_length('كَتَب')::int as l2",
      )
    ).rows[0];
    await su.query("create table letters (w text not null)");
    const letters = ["ت", "ب", "آ", "ا", "أ"];
    await su.query("insert into letters(w) select unnest($1::text[])", [letters]);
    const defOrder = (await su.query<{ w: string }>("select w from letters order by w")).rows.map(
      (r) => r.w,
    );
    const cpOrder = (
      await su.query<{ w: string }>('select w from letters order by w collate "C"')
    ).rows.map((r) => r.w);

    await su.query("create table sortw (w text not null)");
    await su.query("insert into sortw(w) select unnest($1::text[])", [ARABIC_SORT_INPUT]);
    const sortedWords = (await su.query<{ w: string }>("select w from sortw order by w")).rows.map(
      (r) => r.w,
    );
    // Search collation: ICU primary strength, non-deterministic (ignores diacritics and hamza forms).
    await su.query(
      "create collation arabic_search (provider = icu, locale = 'ar-u-ks-level1', deterministic = false)",
    );
    const srch = (
      await su.query<Record<string, boolean>>(`select
        ('محمد' = 'مُحَمَّد' collate arabic_search) as dia,
        ('أحمد' = 'احمد' collate arabic_search) as alef,
        ('مُحَمَّد علي' like 'محمد%' collate arabic_search) as lk,
        ('علي' = 'على' collate arabic_search) as ya,
        ('مدرسة' = 'مدرسه' collate arabic_search) as ta`)
    ).rows[0];

    const report: CapabilityReport = {
      version: info.version,
      versionNum: Number(info.num),
      encoding: info.enc,
      collate: info.collate,
      localeProvider: info.prov,
      icuLocale: info.icu,
      icuCollations: info.n,
      extensions: ext,
      genRandomUuid: uuid,
      citextCaseInsensitive: ci,
      rls: {
        relRowSecurity: flags?.rs ?? false,
        relForceRowSecurity: flags?.frs ?? false,
        appUserIsSuperuser: roleRow?.rolsuper ?? true,
        appUserOwnsTable: flags?.owner === appUser,
        superuserSeesAll: superSees,
        noContextRows: noContext,
        ownRows: own,
        crossUserInsertBlocked: insertBlocked,
        crossUserUpdateCount: crossUpdate,
        ownerWithoutContextRows: ownerNoCtx,
      },
      setConfigAfterCommit: afterCommit,
      appendOnly: { updateError, deleteError },
      advisory: { first, secondWhileHeld: secondHeld, secondAfterRelease: secondAfter, xact },
      arabic: {
        roundTripOk: JSON.stringify(back) === JSON.stringify([...words].sort()),
        charLengths: lengths,
        expectedCharLengths: expectedLengths,
        diacriticsDistinct: dia?.distinct === true && dia.l1 === 3 && dia.l2 === 5,
        defaultOrder: defOrder,
        defaultOrderAlefBeforeBa:
          defOrder.indexOf("ب") >
          Math.max(defOrder.indexOf("ا"), defOrder.indexOf("أ"), defOrder.indexOf("آ")),
        codepointOrder: cpOrder,
        expectedCodepointOrder: [...letters].sort(),
        sortedWords,
        search: {
          diacriticsEqual: srch?.dia === true,
          alefHamzaEqual: srch?.alef === true,
          likePrefixIgnoresDiacritics: srch?.lk === true,
          yaAlefMaksuraEqual: srch?.ya === true,
          taMarbutaHaEqual: srch?.ta === true,
        },
      },
    };
    return report;
  } finally {
    for (const c of clients.slice(1)) await c.end().catch(() => undefined);
    await root.query(`drop database if exists ${dbName} with (force)`).catch(() => undefined);
    await root.query(`drop role if exists ${appUser}`).catch(() => undefined);
    await root.query(`drop role if exists ${owner}`).catch(() => undefined);
    await root.end().catch(() => undefined);
  }
}
