"""Tests the company engine in a separate folder, without calling any model."""
import sys, tempfile, base64, io, zipfile
from pathlib import Path
R=Path(__file__).resolve().parents[1]; sys.path[:0]=[str(R/'harness'),str(R/'backend')]
from tai_harness import azienda
azienda.CARTELLA=Path(tempfile.mkdtemp())/'azienda'
import app as A
vere=lambda: {str(f):f.read_bytes() for f in (R/'azienda').rglob('*') if f.is_file()}
prima=vere()
from fastapi.testclient import TestClient
c=TestClient(A.app)
b=lambda x: base64.b64encode(x).decode()
ok=lambda n,v: print('ok ' if v else 'NO ',n)
ok('empty',c.get('/api/stato').json()['azienda']=={'profilo':{},'proposte':None,'documenti':[]})
c.put('/api/azienda',json={'nome':' Test Ltd ','cosa':'We sell screws.'}); r=c.put('/api/azienda',json={'errore':'Codes get mixed up.'}).json()
ok('profile adds up',r['profilo']=={'nome':'Test Ltd','cosa':'We sell screws.','errore':'Codes get mixed up.'})
def carica(n,d): return c.post('/api/azienda/documenti',json={'nome':n,'contenuto':b(d)})
ok('txt',carica('Office rules.txt',('Codes are read twice, always. '*3).encode()).status_code==200)
z=io.BytesIO()
with zipfile.ZipFile(z,'w') as f: f.writestr('word/document.xml','<w:document><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Returns</w:t></w:r></w:p><w:p ><w:r><w:t xml:space="preserve">A return &amp; an exchange are </w:t></w:r><w:r><w:t>approved within the day, not later.</w:t></w:r></w:p></w:document>')
r=carica('Returns procedure.docx',z.getvalue()); t=[d for d in r.json()['documenti'] if 'returns' in d['nome']][0]; ok('docx '+repr(t['testo'][:80]),'## Returns' in t['testo'] and 'return & an exchange are approved' in t['testo'])
import subprocess
pdf=Path(tempfile.mkdtemp())/'a.pdf'
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    g=p.chromium.launch(); q=g.new_page(); q.set_content('<h1>Shifts</h1><p>Whoever closes the warehouse switches off the press and writes it on the sheet.</p>'); q.pdf(path=str(pdf)); g.close()
r=carica('Shifts.pdf',pdf.read_bytes()); ok('pdf',r.status_code==200 and 'switches off the press' in str(r.json()))
for n,d in (('photo.jpg',b'x'*99),('broken.pdf',b'x'*99),('broken.docx',b'x'*99),('empty.txt',b'hello')):
    r=carica(n,d); ok(f'{n} -> {r.json()["detail"]}',r.status_code==400)
ok('percorsi',c.delete('/api/azienda/documenti/..%2Fprofilo.json').status_code==404 and azienda.profilo()['nome']=='Test Ltd')
A.manca_per=lambda m,imp=None:'' 
visto={}
class Finto:
    def __init__(s,*a): pass
    def chiedi(s,fase,ruolo,testo,schema,sforzo):
        visto['t']=testo
        x=dict(titolo='Reading codes',perche='p',frase='Codes are read twice',obiettivo='Reads the code twice',errore='e',per_chi='Warehouse',minuti=90,documenti=['office-rules.md','made-up.md'])
        return {'proposte':[x,{**x,'frase':'never said'},x,x]}
azienda.LLM=Finto
r=c.post('/api/azienda/proposte',json={}).json()['proposte']
ok('suggestions cleaned',len(r['elenco'])==3 and r['elenco'][0]['documenti']==['office-rules.md'] and r['elenco'][0]['minuti']==60 and r['elenco'][1]['frase']=='' and r['elenco'][0]['frase'] and not r['vecchie'])
ok('suggestions old after a change',c.put('/api/azienda',json={'cosa':'Something else.'}).json()['proposte']['vecchie'])
fatti=[]
class GiroFinto:
    def __init__(s,kit,*a): s.kit=kit
    def esegui(s): fatti.append(s.kit)
A.Giro=GiroFinto
nuovo={'obiettivo':'Can read a code without mistakes','documenti':['office-rules.md','../profilo.json']}
r=c.post('/api/giri',json={'nuovo':nuovo,'modalita':'finto'}); ok('fake not allowed: '+r.json()['detail'][:40],r.status_code==400 and not (azienda.CARTELLA/'training').exists())
r=c.post('/api/giri',json={'nuovo':nuovo,'modalita':'abbonamento'}); ok('giro',r.status_code==200)
from tai_harness.kit import carica_kit
import time
for _ in range(50):
    if fatti: break
    time.sleep(.02)
k=carica_kit(fatti[0]); ok('valid kit '+str([f.nome for f in k.fonti])+' '+k.brief['azienda'],[f.nome for f in k.fonti]==['azienda.md','office-rules.md'])
ok('kit in the list',any(x['vostro'] and x['nome']==k.nome for x in c.get('/api/stato').json()['kit']))
ok('kit outside the folder',c.post('/api/giri',json={'kit':'../backend','modalita':'abbonamento'}).status_code==404)
ok('real profile untouched',vere()==prima)
