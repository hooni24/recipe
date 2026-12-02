// SQLite 저장소. 배열 필드는 JSON 텍스트로 저장한다.
import { DatabaseSync } from "node:sqlite";

const SCHEMA = `
create table if not exists recipes (
  id integer primary key autoincrement,
  title text not null,
  description text not null default '',
  servings text not null default '',
  time text not null default '',
  emoji text not null default '🍽️',
  tags text not null default '[]',
  ingredients text not null default '[]',
  steps text not null default '[]',
  source_url text not null default '',
  note text not null default '',
  created_at text not null,
  updated_at text not null
);
create table if not exists photos (
  id integer primary key autoincrement,
  recipe_id integer not null references recipes(id) on delete cascade,
  filename text not null,
  position integer not null
);
create index if not exists photos_recipe on photos(recipe_id, position);
`;

export function openDb(path) {
  const db = new DatabaseSync(path);
  db.exec("pragma foreign_keys = on");
  if (path !== ":memory:") db.exec("pragma journal_mode = wal");
  db.exec(SCHEMA);
  return db;
}

const photoOf = (row) => ({ id: row.id, url: `/uploads/${row.filename}` });

function toRecipe(row, photos) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    servings: row.servings,
    time: row.time,
    emoji: row.emoji,
    tags: JSON.parse(row.tags),
    ingredients: JSON.parse(row.ingredients),
    steps: JSON.parse(row.steps),
    sourceUrl: row.source_url,
    note: row.note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    photos,
  };
}

function photosOf(db, recipeId) {
  return db
    .prepare("select id, filename from photos where recipe_id = ? order by position, id")
    .all(recipeId)
    .map(photoOf);
}

export function listRecipes(db) {
  const rows = db.prepare("select * from recipes order by updated_at desc, id desc").all();
  const byRecipe = new Map();
  for (const p of db.prepare("select id, recipe_id, filename from photos order by position, id").all()) {
    if (!byRecipe.has(p.recipe_id)) byRecipe.set(p.recipe_id, []);
    byRecipe.get(p.recipe_id).push(photoOf(p));
  }
  return rows.map((row) => toRecipe(row, byRecipe.get(row.id) ?? []));
}

export function getRecipe(db, id) {
  const row = db.prepare("select * from recipes where id = ?").get(id);
  return row ? toRecipe(row, photosOf(db, id)) : null;
}

const fields = (i) => [
  i.title, i.description, i.servings, i.time, i.emoji,
  JSON.stringify(i.tags), JSON.stringify(i.ingredients), JSON.stringify(i.steps),
  i.sourceUrl, i.note,
];

export function createRecipe(db, input) {
  const now = new Date().toISOString();
  const res = db
    .prepare(
      `insert into recipes (title, description, servings, time, emoji, tags, ingredients, steps,
         source_url, note, created_at, updated_at) values (?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .run(...fields(input), now, now);
  return getRecipe(db, Number(res.lastInsertRowid));
}

export function updateRecipe(db, id, input) {
  const res = db
    .prepare(
      `update recipes set title=?, description=?, servings=?, time=?, emoji=?, tags=?, ingredients=?,
         steps=?, source_url=?, note=?, updated_at=? where id=?`,
    )
    .run(...fields(input), new Date().toISOString(), id);
  return res.changes === 0 ? null : getRecipe(db, id);
}

export function deleteRecipe(db, id) {
  if (!db.prepare("select 1 from recipes where id = ?").get(id)) return null;
  const files = db
    .prepare("select filename from photos where recipe_id = ? order by position, id")
    .all(id)
    .map((r) => r.filename);
  db.prepare("delete from recipes where id = ?").run(id);
  return files;
}

export function countPhotos(db, recipeId) {
  return db.prepare("select count(*) c from photos where recipe_id = ?").get(recipeId).c;
}

export function addPhoto(db, recipeId, filename) {
  if (!db.prepare("select 1 from recipes where id = ?").get(recipeId)) return null;
  const next = db.prepare("select coalesce(max(position), 0) + 1 n from photos where recipe_id = ?").get(recipeId).n;
  const res = db
    .prepare("insert into photos (recipe_id, filename, position) values (?,?,?)")
    .run(recipeId, filename, next);
  return photoOf({ id: Number(res.lastInsertRowid), filename });
}

export function removePhoto(db, recipeId, photoId) {
  const row = db.prepare("select filename from photos where id = ? and recipe_id = ?").get(photoId, recipeId);
  if (!row) return null;
  db.prepare("delete from photos where id = ?").run(photoId);
  return row.filename;
}
