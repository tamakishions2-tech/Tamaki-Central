import numpy as np, cv2, json, sys
from PIL import Image
from scipy import ndimage as nd
out=json.load(open('p2.json'))
L=lambda f: np.asarray(Image.open(f).convert('RGBA'))
for nome in sys.argv[1:]:
  B=L(f'pecas/{nome}_corpo.png'); H0=L(f'pecas/{nome}_c00.png')
  rg=B[...,:3].astype(np.float32).copy(); rg[B[...,3]<128]=0
  best=None
  for s in np.arange(.75,1.35,.01):
    t=cv2.resize(H0,None,fx=s,fy=s,interpolation=cv2.INTER_AREA); m=(t[...,3]>128)
    # tira o meio do rosto (o corpo é liso ali): elipse central
    hh,ww=m.shape; yy,xx=np.mgrid[:hh,:ww]; face=((xx-ww/2)/(ww*.22))**2+((yy-hh*.58)/(hh*.25))**2<1
    mk=(m&~face).astype(np.float32); tg=t[...,:3].astype(np.float32); tg[~m]=0
    reg=rg[:hh+90]
    if reg.shape[0]<=hh or reg.shape[1]<=ww: continue
    r=cv2.matchTemplate(reg,tg,cv2.TM_SQDIFF,mask=np.dstack([mk]*3))/mk.sum()
    v,_,p,_=cv2.minMaxLoc(r)
    if best is None or v<best[0]: best=(v,float(s),p)
  v,s,p=best; print(nome,round(s,3),p,round(v))
  out[nome]['s']=s; out[nome]['p']=list(p)
json.dump(out,open('p2.json','w'),indent=0)
