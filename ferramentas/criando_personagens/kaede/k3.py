import numpy as np, json, os
from PIL import Image
from scipy import ndimage as nd
B=np.asarray(Image.open('pecas/kaede_corpo.png').convert('RGBA')); cls=np.load('kcls.npy')
yy,xx=np.mgrid[:B.shape[0],:B.shape[1]]
D='/home/user/Tamaki-Central/personagens/kaede'; os.makedirs(D,exist_ok=True)
P=10; Wc,Hc=B.shape[1]+2*P,B.shape[0]+2*P
def grava(arr,arq):
  a=arr[...,3]; ys,xs=np.where(a>0)
  if not len(ys): return None
  y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
  Image.fromarray(arr[y0:y1,x0:x1]).save(f'{D}/{arq}','WEBP',quality=90,method=6,exact=True); return {'a':arq,'x':int(x0)+P,'y':int(y0)+P}
def parte(m,arq):
  A=B.copy(); A[...,3]=np.where(m,A[...,3],0); return grava(A,arq)
cab=cls==1; frente=cab&(yy<180)&(xx>95)&(xx<330)
pecas={'cabelo_tras':parte(cab&~frente,'cabelo_tras.webp'),'cabelo_frente':parte(frente,'cabelo_frente.webp'),'pele':parte(cls==2,'pele.webp'),
 'flor':parte(cls==3,'flor.webp'),'tronco':parte(cls==4,'tronco.webp'),'saia':parte(cls==5,'saia.webp'),'meias':parte(cls==6,'meias.webp'),'sapatos':parte(cls==7,'sapatos.webp')}
EXP=['normal','feliz','bravo','triste','surpreso']; NOME={'normal':'Normal','feliz':'Feliz','bravo':'Bravo','triste':'Triste','surpreso':'Surpreso'}
def f(nome,ri,ci): return grava(np.asarray(Image.open(f'kf/{nome}{ri}{ci}.png')),f'{nome}_{EXP[ri]}_{ci}.webp')
olhos=[];sob=[];boca=[]
for ri,e in enumerate(EXP):
  olhos.append({'id':e,'nome':NOME[e],'partes':{'olhos':f('olhos',ri,0)},'fala':{'olhos':f('olhos',ri,1)},'pisca':{'olhos':f('olhos',ri,2)}})
  sob.append({'id':e,'nome':NOME[e],'partes':{'sobrancelhas':f('sobrancelhas',ri,0)}})
  boca.append({'id':e,'nome':NOME[e],'partes':{'boca':f('boca',ri,0)},'fala':{'boca':f('boca',ri,1)}})
um=lambda cam,nome: [{'id':'kaede','nome':nome,'partes':{cam:pecas[cam]}}]
cabelo=['#e05a6a','#2b2233','#5b3a29','#a0522d','#e8c070','#f2efe8','#e86a9a','#5b6fd8','#3ead78','#b07cd8','#ff9f45']
roupa=['#4a5a2a','#2b2233','#e86a9a','#5b6fd8','#3ead78','#ff9f45','#b07cd8','#d94848','#8a5a3a','#f2efe8']
pele=['#e8a878','#ffe3cf','#f5c9a6','#c68458','#9a5c38','#6b3e26','#cfe8c4','#c9d3ff']
olho=['#3a7a2a','#3a2a1e','#5aa7d8','#b07cd8','#e85a5a','#e8b040','#8e8e8e']
kit={'nome':'Kaede (peça por peça)','tela':[Wc,Hc],'tinta':'matiz',
 'camadas':['fundo','cabelo_tras','sapatos','meias','pele','saia','tronco','sobrancelhas','olhos','boca','cabelo_frente','flor'],
 'sentimentos':{e:{'olhos':e,'sobrancelhas':e,'boca':e} for e in EXP if e!='normal'},
 'partes':[
  {'id':'olhos','nome':'Olhos','icone':'👀','paleta':olho,'inicio':'normal','ajuste':True,'itens':olhos},
  {'id':'sobrancelhas','nome':'Sobrancelhas','icone':'〰','opcional':True,'corDe':'cabelo','itens':sob},
  {'id':'boca','nome':'Boca','icone':'👄','cores':False,'itens':boca},
  {'id':'cabelo','nome':'Cabelo','icone':'💇','opcional':True,'paleta':cabelo,'itens':[{'id':'kaede','nome':'Cachos longos','partes':{'cabelo_tras':pecas['cabelo_tras'],'cabelo_frente':pecas['cabelo_frente']}}]},
  {'id':'pele','nome':'Pele','icone':'🧑','paleta':pele,'ajuste':False,'itens':um('pele','Elfa')},
  {'id':'tronco','nome':'Blusa','icone':'👚','opcional':True,'paleta':roupa,'itens':um('tronco','Blusa e colete')},
  {'id':'saia','nome':'Saia','icone':'👗','opcional':True,'paleta':roupa,'itens':um('saia','Saia com babado')},
  {'id':'meias','nome':'Meias','icone':'🧦','opcional':True,'paleta':roupa,'itens':um('meias','Meias com laço')},
  {'id':'sapatos','nome':'Sapatos','icone':'🥾','opcional':True,'paleta':roupa,'itens':um('sapatos','Botinhas')},
  {'id':'flor','nome':'Acessório','icone':'🌼','opcional':True,'paleta':roupa,'itens':um('flor','Flor no cabelo')},
 ]}
for p in kit['partes']:
  if p['id'] not in ('olhos',): p.setdefault('inicio',p['itens'][0]['id'])
  for it in p['itens']:
    pass
json.dump(kit,open(f'{D}/kit.json','w'),ensure_ascii=False)
I='/home/user/Tamaki-Central/personagens/indice.json'; idx=json.load(open(I))
idx=[x for x in idx if 'kaede' not in x['arquivo']]+[{'arquivo':'personagens/kaede/kit.json','nome':'Kaede (peça por peça)','nota':'olhos, sobrancelhas, boca, cabelo, pele, blusa, saia, meias, sapatos, flor'}]
json.dump(idx,open(I,'w'),ensure_ascii=False,indent=1)
print(Wc,Hc)
