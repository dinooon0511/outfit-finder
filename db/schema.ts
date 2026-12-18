import {sqliteTable,text,integer,index} from 'drizzle-orm/sqlite-core';
export const members=sqliteTable('members',{
 id:text('id').primaryKey(), until:integer('until').notNull(), trial:integer('trial').notNull(), rev:integer('rev').notNull(), obj:text('obj'), last:text('last')
},t=>[index('due').on(t.until)]);
export const garbage=sqliteTable('garbage',{obj:text('obj').primaryKey(),due:integer('due').notNull()},t=>[index('cleanup').on(t.due)]);
export const maintenance=sqliteTable('maintenance',{id:integer('id').primaryKey(),started:integer('started').notNull(),completed:integer('completed').notNull()});
