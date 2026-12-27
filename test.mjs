import assert from 'node:assert/strict'
import test from 'node:test'
process.env.PORT='0'
process.env.DB_FILE=':memory:'
const {server}=await import('./server.mjs')
const url='http://127.0.0.1:'+server.address().port
async function request(body,status=200){
  const response=await fetch(url+'/api',body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
  assert.equal(response.status,status)
  return response.json()
}
test('Local API and database',async t=>{
  t.after(()=>server.close())
  const page=await (await fetch(url)).text()
  new Function(page.split('<script>')[1].split('</script>')[0])
  await request({},400)
  const item={description:'Design',units:3,rate:200}
  const issue={action:'issue',client:'Sample',items:[item,item],due:'2030-01-01'}
  await request({...issue,items:[item,{...item,units:0}]},400)
  assert.equal((await request()).bills.length,2)
  const bill=(await request(issue)).bills[0]
  assert.equal(bill.total,1200)
  const pay={action:'pay',id:bill.id,amount:700}
  await request(pay)
  await request(pay,409)
  assert.equal((await request()).bills[0].paid,700)
  assert.equal((await request({...pay,amount:500})).bills[0].paid,1200)
})
