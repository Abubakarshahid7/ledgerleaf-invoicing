import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { once } from 'node:events'

const port = Number(process.env.PORT ?? 4411)
const db = new DatabaseSync(process.env.DB_FILE || new URL('./data.sqlite',import.meta.url))
const page = readFileSync(new URL('./index.html',import.meta.url))
const query = sql => db.prepare(sql)
function check(value,message='Invalid request',status=400){
  if(!value) throw Object.assign(new Error(message),{status})
}
function label(value){
  check(typeof value==='string' && value.trim().length && value.length<=60,'Enter a name up to 60 characters.')
  return value.trim()
}
db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;')
db.exec(`
CREATE TABLE IF NOT EXISTS invoices(id INTEGER PRIMARY KEY,client TEXT NOT NULL,due TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS lines(invoice INTEGER REFERENCES invoices,description TEXT,units INTEGER,rate INTEGER);
CREATE TABLE IF NOT EXISTS payments(invoice INTEGER REFERENCES invoices,amount INTEGER,posted TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE VIEW IF NOT EXISTS ledger AS SELECT *,
  (SELECT sum(units*rate) FROM lines WHERE invoice=i.id) AS total,
  coalesce((SELECT sum(amount) FROM payments WHERE invoice=i.id),0) AS paid
  FROM invoices i;
`)
if(!query('SELECT id FROM invoices LIMIT 1').get()){
  db.exec(`BEGIN;
    INSERT INTO invoices VALUES(1,'Cedar Studio',date('now','+7 days')),(2,'West Paper Co.',date('now','-3 days'));
    INSERT INTO lines VALUES(1,'Website design',1,85000),(1,'Hosting',3,2500),(2,'Brand identity',1,68000);
    INSERT INTO payments(invoice,amount) VALUES(1,25000);
    COMMIT;`)
}
function snapshot(){
  return {
    today:new Date().toISOString().slice(0,10),
    bills:query('SELECT * FROM ledger ORDER BY id DESC').all(),
    lines:query('SELECT * FROM lines').all(),
    payments:query('SELECT * FROM payments ORDER BY rowid DESC').all()
  }
}
function change({action,id,amount,client,due,items}){
  if(action==='pay'){
    check(Number.isInteger(id) && Number.isSafeInteger(amount) && amount>0)
    const bill=query('SELECT * FROM ledger WHERE id=?').get(id)
    check(bill && amount<=bill.total-bill.paid,'Payment exceeds the remaining balance.',409)
    query('INSERT INTO payments(invoice,amount) VALUES(?,?)').run(id,amount)
    return
  }
  check(action==='issue' && Array.isArray(items) && items.length>0 && items.length<=20)
  check(typeof due==='string' && /^\d{4}-\d\d-\d\d$/.test(due) && Number.isFinite(Date.parse(due)) &&
    new Date(due).toISOString().startsWith(due),'Invalid due date.')
  const invoice=query('INSERT INTO invoices(client,due) VALUES(?,?)').run(label(client),due).lastInsertRowid
  for(const item of items){
    check(item && Number.isInteger(item.units) && item.units>0 && item.units<=10000 &&
      Number.isInteger(item.rate) && item.rate>0 && item.rate<=10000000,'Check quantities and prices.')
    query('INSERT INTO lines VALUES(?,?,?,?)').run(invoice,label(item.description),item.units,item.rate)
  }
}

export const server = createServer(async (req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Frame-Options','DENY')
  res.setHeader('X-Content-Type-Options','nosniff')
  try {
    const host='127.0.0.1:'+server.address().port
    check(req.headers.host===host, 'Use the printed local URL.',403)
    if(req.url==='/' && req.method==='GET'){
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'})
      return res.end(page)
    }
    res.setHeader('Content-Type','application/json')
    check(req.url==='/api','Unknown route',404)
    if(req.method==='POST'){
      check(!req.headers.origin || req.headers.origin==='http://'+host,'Invalid origin',403)
      check(req.headers['content-type']==='application/json','Expected JSON',415)
      let raw=''
      req.setEncoding('utf8')
      for await(const chunk of req){
        raw+=chunk
        check(raw.length<=8192,'Request too large',413)
      }
      let body
      try { body=JSON.parse(raw) } catch { check(false) }
      check(body && typeof body==='object')
      db.exec('BEGIN IMMEDIATE')
      try {
        change(body)
        db.exec('COMMIT')
      } catch(error){
        db.exec('ROLLBACK')
        throw error
      }
    } else check(req.method==='GET','Unsupported method',405)
    res.end(JSON.stringify(snapshot()))
  } catch(error){
    res.statusCode=error.status || 500
    res.end(JSON.stringify({error:error.status?error.message:'Database unavailable'}))
  }
})
server.listen(port,'127.0.0.1')
await once(server,'listening')
console.log('http://127.0.0.1:'+server.address().port)
server.on('close',()=>db.close())
