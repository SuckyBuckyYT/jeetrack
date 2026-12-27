import {integer,sqliteTable,text} from 'drizzle-orm/sqlite-core'
export const users=sqliteTable('users',{
  uid:text('uid').primaryKey(),
  salt:text('salt').notNull(),
  verifier:text('verifier').notNull(),
  payload:text('payload').notNull(),
  revision:integer('revision').notNull().default(1)
})
export const sessions=sqliteTable('sessions',{
  digest:text('digest').primaryKey(),
  uid:text('uid').notNull().references(()=>users.uid,{onDelete:'cascade'}),
  expires:integer('expires').notNull()
})
export const limits=sqliteTable('limits',{
  bucket:text('bucket').primaryKey(),
  count:integer('count').notNull(),
  expires:integer('expires').notNull()
})
