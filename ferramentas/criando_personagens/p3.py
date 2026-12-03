import numpy as np, cv2, json, os
from PIL import Image
from scipy import ndimage as nd
info=json.load(open('p2.json')); p1=json.load(open('p1.json'))
NOMES={'aoi':'Aoi','momo':'Momo','banji':'Banji','hiyori':'Hiyori','shun':'Shun','kaname':'Kaname','kaede':'Kaede','kenichi':'Kenichi','tamaki_crianca':'Tamaki criança','kaoro':'Kaoro'}
EXP=['normal','feliz','bravo','triste','surpreso']
D='/home/user/Tamaki-Central/personagens/turma'; os.makedirs(D,exist_ok=True)
L=lambda f: np.asarray(Image.open(f).convert('RGBA'))
pecas={}; caixas=[]
for n,o in info.items():
  B=L(f'pecas/{n}_corpo.png'); s=o['s']; p=o['p']; h0,w0=o['tam0']
  hx0,hy0,hw,hh=p[0],p[1],w0*s,h0*s; neck=(hx0+hw/2,hy0+hh)
  # máscara da cabeça normal no corpo
  H0=cv2.resize(L(f'pecas/{n}_c00.png'),(round(w0*s),round(h0*s)),interpolation=cv2.INTER_AREA)
  M=np.zeros(B.shape[:2],bool); y0,x0=round(hy0),round(hx0); hh_,ww_=H0.shape[:2]
  ys,xs=slice(max(0,y0),min(B.shape[0],y0+hh_)),slice(max(0,x0),min(B.shape[1],x0+ww_))
  M[ys,xs]=H0[ys.start-y0:ys.stop-y0, xs.start-x0:xs.stop-x0,3]>40
  R=nd.binary_dilation(M,iterations=6)
  if n!='aoi':
    yy,xx=np.mgrid[:B.shape[0],:B.shape[1]]
    R|=(yy<hy0+hh*.62)&(xx>hx0-70)&(xx<hx0+hw+70)
  C=B.copy(); C[...,3]=np.where(R,0,C[...,3])
  lb,k=nd.label(C[...,3]>0,np.ones((3,3)))
  if k>1:
    sz=nd.sum(np.ones_like(lb),lb,range(1,k+1)); C[...,3]=np.where(np.isin(lb,[i+1 for i,v in enumerate(sz) if v>600]),C[...,3],0)
  pecas[n]={'neck':neck,'corpo':C,'cabs':{}}
  caixas.append((-neck[0],-neck[1],B.shape[1]-neck[0],B.shape[0]-neck[1]))
  for ri,row in enumerate(p1[n]['cab']):
    for ci in range(len(row)):
      Hk=L(f'pecas/{n}_c{ri}{ci}.png'); d=o['des'][f'{ri}{ci}']
      Hs=cv2.resize(Hk,(round(Hk.shape[1]*s),round(Hk.shape[0]*s)),interpolation=cv2.INTER_AREA)
      ox,oy=hx0-d[0]*s, hy0-d[1]*s
      pecas[n]['cabs'][(ri,ci)]=(Hs,ox-neck[0],oy-neck[1])
      caixas.append((ox-neck[0],oy-neck[1],ox-neck[0]+Hs.shape[1],oy-neck[1]+Hs.shape[0]))
X0=min(c[0] for c in caixas)-20; Y0=min(c[1] for c in caixas)-20; X1=max(c[2] for c in caixas)+20; Y1=max(c[3] for c in caixas)+20
Wc=int(np.ceil(max(-X0,X1)*2)); Hc=int(np.ceil(Y1-Y0)); NX=Wc/2; NY=-Y0
print('tela',Wc,Hc,'pescoço',NX,NY)
def grava(arr,arq):
  a=arr[...,3]; ys,xs=np.where(a>0); y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
  Image.fromarray(arr[y0:y1,x0:x1]).save(f'{D}/{arq}','WEBP',quality=88,method=6); return int(x0),int(y0)
corpos=[];cabecas=[]
for n,P in pecas.items():
  C=P['corpo']; bx,by=grava(C,f'{n}_corpo.webp')
  corpos.append({'id':n,'nome':NOMES[n],'partes':{'corpo':{'a':f'{n}_corpo.webp','x':round(bx-P['neck'][0]+NX,1),'y':round(by-P['neck'][1]+NY,1)}}})
  ex={}
  for ri in range(5):
    if (ri,0) not in P['cabs']: continue
    def ref(ci):
      Hs,ox,oy=P['cabs'][(ri,ci)]; cx,cy=grava(Hs,f'{n}_{EXP[ri]}_{ci}.webp'); return {'a':f'{n}_{EXP[ri]}_{ci}.webp','x':round(ox+cx+NX,1),'y':round(oy+cy+NY,1)}
    ex[EXP[ri]]={'partes':{'cabeca':ref(0)},'fala':{'cabeca':ref(1)},'pisca':{'cabeca':ref(2)}}
  cabecas.append({'id':n,'nome':NOMES[n],'expressoes':ex,'partes':ex['normal']['partes']})
fundo=['#ffe8f0','#e3ecff','#e6f7e9','#fff4d9','#ece3ff','#3a3168','#2a2440']
open(f'{D}/fundo_liso.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{Wc}" height="{Hc}"><rect width="{Wc}" height="{Hc}" fill="#ffffff"/></svg>')
open(f'{D}/fundo_circulo.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{Wc}" height="{Hc}"><rect width="{Wc}" height="{Hc}" fill="#f4f4f4"/><circle cx="{Wc/2}" cy="{NY}" r="{Wc*.42}" fill="#ffffff"/></svg>')
open(f'{D}/fundo_chao.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{Wc}" height="{Hc}"><rect width="{Wc}" height="{Hc}" fill="#ffffff"/><rect y="{Hc*.82}" width="{Wc}" height="{Hc*.18}" fill="#d8d8d8"/><ellipse cx="{Wc/2}" cy="{Hc*.9}" rx="{Wc*.3}" ry="{Hc*.025}" fill="#b0b0b0"/></svg>')
kit={'nome':'A turma (corpo inteiro)','tela':[Wc,Hc],'tinta':'multiplicar','camadas':['fundo','corpo','cabeca'],
 'partes':[
  {'id':'cabeca','nome':'Cabeça','icone':'🙂','cores':False,'itens':cabecas},
  {'id':'expressao','nome':'Expressão','icone':'😮','de':'cabeca','cores':False,'ajuste':False,'itens':[{'id':e,'nome':e.capitalize()} for e in EXP]},
  {'id':'corpo','nome':'Corpo e roupa','icone':'👕','cores':False,'itens':corpos},
  {'id':'fundo','nome':'Fundo','icone':'🖼','opcional':True,'inicio':None,'fundo':True,'paleta':fundo,'ajuste':False,'itens':[{'id':'liso','partes':{'fundo':'fundo_liso.svg'}},{'id':'circulo','partes':{'fundo':'fundo_circulo.svg'}},{'id':'chao','partes':{'fundo':'fundo_chao.svg'}}]}]}
json.dump(kit,open(f'{D}/kit.json','w'),ensure_ascii=False)
I='/home/user/Tamaki-Central/personagens/indice.json'; idx=json.load(open(I))
idx=[x for x in idx if 'turma' not in x['arquivo']]+[{'arquivo':'personagens/turma/kit.json','nome':'A turma (corpo inteiro)','nota':'10 personagens das fichas de expressões: cabeça, 5 expressões e corpo'}]
json.dump(idx,open(I,'w'),ensure_ascii=False,indent=1)
