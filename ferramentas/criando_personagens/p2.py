# 2) acha escala/posição da cabeça normal no corpo e alinha as outras expressões à normal
import numpy as np, cv2, json
from PIL import Image
from scipy import ndimage as nd
info=json.load(open('p1.json')); out={}
L=lambda f: np.asarray(Image.open(f).convert('RGBA'))
def limpa(r): # tira restos pequenos encostados na borda de cima/baixo
  lb,n=nd.label(r[...,3]>0,np.ones((3,3)))
  if n<2: return r
  sz=nd.sum(np.ones_like(lb),lb,range(1,n+1)); big=np.argmax(sz)+1
  r=r.copy(); r[...,3]=np.where((lb==big)|np.isin(lb,[i+1 for i,s in enumerate(sz) if s>4000]),r[...,3],0); return r
for nome in info:
  B=L(f'pecas/{nome}_corpo.png'); H0=limpa(L(f'pecas/{nome}_c00.png'))
  bh=int(B.shape[0]*.5); reg=B[:bh]
  rg=cv2.cvtColor(np.ascontiguousarray(reg[...,:3]),cv2.COLOR_RGB2GRAY).astype(np.float32)
  rg[reg[...,3]<128]=255
  best=None
  for s in np.arange(.65,1.5,.02):
    t=cv2.resize(H0,None,fx=s,fy=s,interpolation=cv2.INTER_AREA)
    if t.shape[0]+70>=rg.shape[0] or t.shape[1]>=rg.shape[1]: continue
    tg=cv2.cvtColor(np.ascontiguousarray(t[...,:3]),cv2.COLOR_RGB2GRAY).astype(np.float32); m=(t[...,3]>128)
    # só o contorno de fora pesa (o rosto do corpo é liso): máscara = anel da silhueta
    anel=(m & ~nd.binary_erosion(m,iterations=int(18*s))).astype(np.float32)
    tg[~m]=255
    r=cv2.matchTemplate(rg[:t.shape[0]+70],tg,cv2.TM_SQDIFF,mask=anel)/anel.sum()
    v,_,p,_=cv2.minMaxLoc(r)
    if best is None or v<best[0]: best=(v,float(s),p)
  v,s,p=best
  # refina com passo fino
  for s2 in np.arange(s-.02,s+.021,.005):
    t=cv2.resize(H0,None,fx=s2,fy=s2,interpolation=cv2.INTER_AREA)
    tg=cv2.cvtColor(np.ascontiguousarray(t[...,:3]),cv2.COLOR_RGB2GRAY).astype(np.float32); m=(t[...,3]>128)
    anel=(m & ~nd.binary_erosion(m,iterations=int(18*s2))).astype(np.float32); tg[~m]=255
    r=cv2.matchTemplate(rg[:t.shape[0]+70],tg,cv2.TM_SQDIFF,mask=anel)/anel.sum(); v2,_,p2,_=cv2.minMaxLoc(r)
    if v2<v: v,s,p=v2,float(s2),p2
  print(nome,'escala',round(s,3),'pos',p,'erro',round(v,1))
  # outras expressões: desloca para casar com a normal (mesma escala)
  m0=(H0[...,3]>128).astype(np.float32); des={}
  for ri,row in enumerate(info[nome]['cab']):
    for ci,_ in enumerate(row):
      Hk=limpa(L(f'pecas/{nome}_c{ri}{ci}.png')); Image.fromarray(Hk).save(f'pecas/{nome}_c{ri}{ci}.png')
      mk=(Hk[...,3]>128).astype(np.float32)
      P=40; big=np.pad(mk,P); r=cv2.matchTemplate(big,m0,cv2.TM_CCORR_NORMED); _,_,_,q=cv2.minMaxLoc(r)
      des[f'{ri}{ci}']=[q[0]-P,q[1]-P]  # posição da célula k em relação à normal
  out[nome]={'s':s,'p':list(p),'des':des,'tam0':list(H0.shape[:2])}
json.dump(out,open('p2.json','w'),indent=0)
