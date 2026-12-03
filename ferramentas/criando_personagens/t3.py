import numpy as np, json, os, glob
from PIL import Image
O=json.load(open('p2.json'))
NOMES={'aoi':'Aoi','momo':'Momo','banji':'Banji','hiyori':'Hiyori','shun':'Shun','kaname':'Kaname','kaede':'Kaede','kenichi':'Kenichi','tamaki_crianca':'Tamaki criança','kaoro':'Kaoro'}
EXP=['normal','feliz','bravo','triste','surpreso']; NE={'normal':'Normal','feliz':'Feliz','bravo':'Bravo','triste':'Triste','surpreso':'Surpreso'}
D='/home/user/Tamaki-Central/personagens/turma'
old=json.load(open(D+'/kit.json')); NX,NY=245,345.96; Wc,Hc=old['tela']
for f in glob.glob(D+'/*.webp'): os.remove(f)
# trocas: (personagem, expressão, camada, modo) -> célula (linha, coluna)
TROCA={('momo','bravo','olhos','partes'):(1,2),('momo','bravo','boca','partes'):(2,0),('momo','feliz','olhos','pisca'):(1,0),
 ('kaoro','bravo','olhos','pisca'):(0,2),('kaoro','triste','olhos','pisca'):(0,2),('kaoro','surpreso','olhos','pisca'):(0,2)}
def grava(arr,arq,dx,dy):
  a=arr[...,3]; ys,xs=np.where(a>3)
  if not len(ys): return None
  y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
  Image.fromarray(arr[y0:y1,x0:x1]).save(f'{D}/{arq}','WEBP',quality=90,method=6,exact=True); return {'a':arq,'x':round(float(x0+dx),1),'y':round(float(y0+dy),1)}
itens=[]
for n,o in O.items():
  s=o['s']; p=o['p']; h0,w0=o['tam0']; neck=(p[0]+w0*s/2,p[1]+h0*s); dx,dy=NX-neck[0],NY-neck[1]
  B=np.asarray(Image.open(f'pecas/{n}_corpo.png').convert('RGBA'))
  ex={}
  def peca(cam,e,modo,cel):
    ri,ci=TROCA.get((n,e,cam,modo),cel)
    return grava(np.asarray(Image.open(f'tf/{n}/{cam}_{EXP[ri]}_{ci}.png')),f'{n}_{cam}_{EXP[ri]}_{ci}.webp',dx,dy)
  for ri,e in enumerate(EXP):
    ex[e]={'partes':{'olhos':peca('olhos',e,'partes',(ri,0)),'boca':peca('boca',e,'partes',(ri,0))},
           'fala':{'boca':peca('boca',e,'fala',(ri,1))},'pisca':{'olhos':peca('olhos',e,'pisca',(ri,2))}}
  it={'id':n,'nome':NOMES[n],'partes':{'corpo':grava(B,f'{n}_corpo.webp',dx,dy)},'expressoes':ex}
  print(n,it['partes']['corpo']); itens.append(it)
fundo=[p for p in old['partes'] if p['id']=='fundo'][0]
kit={'nome':'A turma (corpo inteiro)','tela':[Wc,Hc],'tinta':'multiplicar','camadas':['fundo','corpo','olhos','boca'],
 'zoom':[NX-150,NY-330,300,380],
 'partes':[
  {'id':'corpo','nome':'Personagem','icone':'🧍','cores':False,'itens':itens},
  {'id':'olhos','nome':'Olhos','icone':'👀','de':'corpo','camadas':['olhos'],'ajuste':False,'cores':False,'itens':[{'id':e,'nome':NE[e]} for e in EXP]},
  {'id':'boca','nome':'Boca','icone':'👄','de':'corpo','camadas':['boca'],'ajuste':False,'cores':False,'itens':[{'id':e,'nome':NE[e]} for e in EXP]},
  fundo]}
json.dump(kit,open(D+'/kit.json','w'),ensure_ascii=False)
