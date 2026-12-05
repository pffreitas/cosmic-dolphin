import { randomUUID, createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { sql } from "kysely";
import {
  getTestDatabase,
  clearDatabase,
  closeTestDatabase,
} from "@cosmic-dolphin/shared/dist/test-utils/database";
async function main() {
  const db = getTestDatabase();
  const option = (name: string, fallback: string) =>
    process.argv.includes(name)
      ? process.argv[process.argv.indexOf(name) + 1]
      : fallback;
  const owners = Number(option("--owners", "10")),
    saves = Number(option("--saves", "10000")),
    chunks = Number(option("--chunks", "25"));
  const output = option("--output", "/tmp/search-capacity"),
    model = "openai/text-embedding-3-small";
  const resume = process.argv.includes("--resume"),
    seedOwner = Number(option("--seed-owner", "-1"));
  if (
    !Number.isSafeInteger(owners) ||
    owners < 1 ||
    !Number.isSafeInteger(saves) ||
    saves < 10000 ||
    !Number.isSafeInteger(chunks) ||
    chunks < 25
  )
    throw new Error("Capacity requires >=10k saves/250k chunks per owner");
  if (!Number.isInteger(seedOwner) || seedOwner < 0 || seedOwner >= owners)
    throw new Error("Choose one bounded --seed-owner ordinal per invocation");
  if (!resume && seedOwner !== 0)
    throw new Error(
      "Only owner0 starts a fresh corpus; later owners require --resume",
    );
  if (new URL(process.env.DATABASE_URL!).port !== "5460")
    throw new Error(
      "Capacity seeding owns only the marked disposable DB on5460",
    );
  const passage = "capacity original article passage for exact search load. "
      .repeat(14)
      .trim(),
    body = Array(chunks).fill(passage).join("\n");
  const started = Date.now();
  await mkdir(output, { recursive: true });
  try {
    if (!resume) await clearDatabase(db);
    await sql`create table if not exists search_capacity_vectors(id integer primary key,embedding vector(1536) not null)`.execute(
      db,
    );
    for (let i = 0; i < 256; i++) {
      const vector = Array.from({ length: 1536 }, (_, j) => {
        const bytes = createHash("sha256").update(`${i}:${j}`).digest();
        return (bytes.readUInt32LE(0) / 4294967295) * 2 - 1;
      });
      await sql`insert into search_capacity_vectors values(${i},${`[${vector.join(",")}]`}::vector) on conflict(id) do nothing`.execute(
        db,
      );
    }
    const existing = await sql<{
      user_id: string;
      ordinal: number;
      saves: string;
    }>`select user_id,min(split_part(source_url,'/',4)::int) ordinal,count(*)::text saves from bookmarks where source_url like 'https://capacity.invalid/%' group by user_id`.execute(
      db,
    );
    const ownerIds = Array.from(
      { length: owners },
      (_, ordinal) =>
        existing.rows.find((row) => row.ordinal === ordinal)?.user_id ??
        randomUUID(),
    );
    if (new Set(ownerIds).size !== owners)
      throw new Error("Capacity owner identities must be distinct");
    for (const [ownerIndex, owner] of ownerIds.entries()) {
      if (seedOwner >= 0 && seedOwner !== ownerIndex) continue;
      console.log(
        JSON.stringify({
          event: "capacity_owner_started",
          ownerOrdinal: ownerIndex,
        }),
      );
      for (
        let offset = Number(
          existing.rows.find((row) => row.user_id === owner)?.saves ?? 0,
        );
        offset < saves;
        offset += 100
      ) {
        const documents = Array.from(
          { length: Math.min(100, saves - offset) },
          (_, index) => ({
            id: randomUUID(),
            source_id: randomUUID(),
            generation: randomUUID(),
            ordinal: offset + index,
            owner,
            title: `capacity original ${ownerIndex} ${offset + index}`,
            url: `https://capacity.invalid/${ownerIndex}/${offset + index}`,
            body,
          }),
        );
        await db.transaction().execute(async (trx) => {
          await sql`select set_config('cosmic.search_current_writer','v2',true)`.execute(
            trx,
          );
          await sql`insert into bookmarks(id,user_id,source_url,title,cosmic_tags,is_archived,processing_status,created_at)
          select id,owner,url,title,array[case when ordinal%10=0 then 'narrow' else 'broad' end],ordinal%2=0,'completed',to_timestamp(1700000000+ordinal)
          from jsonb_to_recordset(${JSON.stringify(documents)}::jsonb) as d(id uuid,owner uuid,url text,title text,ordinal int)`.execute(
            trx,
          );
          await sql`insert into scraped_url_contents(id,bookmark_id,title,content,metadata)
          select source_id,id,title,body,'{"extraction":{"provider":"user_paste","status":"complete"}}'::jsonb
          from jsonb_to_recordset(${JSON.stringify(documents)}::jsonb) as d(source_id uuid,id uuid,title text,body text)`.execute(
            trx,
          );
          await sql`update scraped_url_contents set search_text=content where id=any(${documents.map((d) => d.source_id)}::uuid[])`.execute(
            trx,
          );
          await sql`insert into content_chunks(id,scraped_content_id,chunk_type,index,size,start_position,end_position,source_version,generation)
          select gen_random_uuid(),s.id,'text',n,${passage.length},n*${passage.length + 1},n*${passage.length + 1}+${passage.length},s.search_source_version,d.generation
          from jsonb_to_recordset(${JSON.stringify(documents)}::jsonb) as d(source_id uuid,generation uuid) join scraped_url_contents s on s.id=d.source_id cross join generate_series(0,${chunks - 1}) n`.execute(
            trx,
          );
          await sql`insert into text_chunks(chunk_id,content,embedding,embedding_model)
          select c.id,${passage},v.embedding,${model} from content_chunks c join
          jsonb_to_recordset(${JSON.stringify(documents)}::jsonb) as d(source_id uuid,ordinal int) on d.source_id=c.scraped_content_id
          join search_capacity_vectors v on v.id=(d.ordinal+c.index)%256`.execute(
            trx,
          );
          await sql`update scraped_url_contents s set active_chunk_generation=d.generation from
          jsonb_to_recordset(${JSON.stringify(documents)}::jsonb) as d(source_id uuid,generation uuid) where s.id=d.source_id`.execute(
            trx,
          );
          await sql`update bookmarks b set search_document=lower(concat_ws(E'\n',b.title,b.source_url,array_to_string(b.cosmic_tags,' '),s.search_text)),
          quick_access=concat_ws(' ',b.title,b.source_url,array_to_string(b.cosmic_tags,' ')),search_document_version=1
          from scraped_url_contents s where s.bookmark_id=b.id and b.user_id=${owner} and b.id=any(${documents.map((d) => d.id)}::uuid[])`.execute(
            trx,
          );
        });

        console.log(
          JSON.stringify({
            event: "capacity_seed_progress",
            ownerOrdinal: ownerIndex,
            saves: offset + documents.length,
            chunks: (offset + documents.length) * chunks,
            elapsedMs: Date.now() - started,
          }),
        );
      }
    }
    await sql`analyze`.execute(db);
    const counts = await sql<{
      user_id: string;
      saves: string;
      chunks: string;
    }>`select b.user_id,count(distinct b.id)::text saves,count(c.id)::text chunks from bookmarks b join scraped_url_contents s on s.bookmark_id=b.id join content_chunks c on c.scraped_content_id=s.id group by b.user_id`.execute(
      db,
    );
    const complete =
      counts.rows.length === owners &&
      counts.rows.every(
        (row) =>
          Number(row.saves) === saves && Number(row.chunks) === saves * chunks,
      );
    const identities = await sql<{
      owner: string;
      example: string;
    }>`select user_id owner,min(id::text) example from bookmarks group by user_id`.execute(
      db,
    );
    await writeFile(
      `${output}/${complete ? "corpus" : "corpus.partial"}.json`,
      JSON.stringify(
        {
          complete,
          syntheticCapacityOnly: true,
          model,
          dimension: 1536,
          owners: identities.rows,
          counts: counts.rows,
          seedMs: Date.now() - started,
          denseVectors: true,
        },
        null,
        2,
      ),
    );
    if (!complete && seedOwner < 0)
      throw new Error("Actual capacity corpus counts differ");
  } finally {
    await closeTestDatabase();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
