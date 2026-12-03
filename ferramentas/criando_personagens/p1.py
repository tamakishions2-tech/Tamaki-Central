# 1) tira o fundo, separa corpo e as 15 cabeças de cada ficha
import numpy as np, cv2, sys, json, os
from PIL import Image
from scipy import ndimage as nd
U='/root/.claude/uploads/f62db359-d5a9-504b-b32a-1d2e6beae6d9/'
FICHAS=[('aoi','750e6453'),('momo','feecc9b9'),('banji','9ac89cf7'),('hiyori','1c85d6d0'),('shun','ecb250e1'),('kaname','2c6d09a2'),('kaede','dd50a179'),('kenichi','ad250439'),('tamaki_crianca','b36f7e1e'),('kaoro','b10f510a')]
def alfa(im):
  mn=im.min(2).astype(np.float32)
  W=mn>230
  lab,n=nd.label(W); borda=np.unique(np.r_[lab[0],lab[-1],lab[:,0],lab[:,-1]]); bg=np.isin(lab,borda[borda>0])
  ar=nd.sum(W,lab,range(1,n+1)); puro=nd.mean(mn,lab,range(1,n+1))
  f=np.zeros(n+1,bool); f[1:]=(ar>=900)&(puro>245); bg|=f[lab]
  fg=~bg
  fg=nd.binary_opening(fg,np.ones((3,3)))
  anel=fg&nd.binary_dilation(~fg,np.ones((3,3)))
  al=np.where(fg,255.,0.); al[anel]=np.clip((250-mn[anel])/(250-140)*255,70,255)
  return al.astype(np.uint8)
os.makedirs('pecas',exist_ok=True)
info={}
for nome,arq in FICHAS:
  im=np.asarray(Image.open(U+arq+'-image.png').convert('RGB'))
  al=alfa(im)
  lab,n=nd.label(al>0,np.ones((3,3)))
  objs=nd.find_objects(lab); ar=nd.sum(np.ones_like(lab),lab,range(1,n+1))
  comps=[(i+1,objs[i],ar[i]) for i in range(n) if ar[i]>8000]
  corpo=max([c for c in comps if (c[1][1].start+c[1][1].stop)/2<470],key=lambda c:c[2])
  rgba=np.dstack([im,al])
  def salva(c,f,pad=4):
    sy,sx=c[1]; m=(lab==c[0]); y0,y1,x0,x1=max(0,sy.start-pad),sy.stop+pad,max(0,sx.start-pad),sx.stop+pad
    r=rgba[y0:y1,x0:x1].copy(); r[...,3]=np.where(nd.binary_dilation(m,iterations=2)[y0:y1,x0:x1],r[...,3],0)
    Image.fromarray(r).save(f); return [x0,y0]
  info[nome]={'corpo':salva(corpo,f'pecas/{nome}_corpo.png'),'cab':[]}
  M=al>0; M[:, :470]=False
  # colunas: vãos na projeção
  px=M.sum(0)>0; cols=[]; x=470
  while x<M.shape[1]:
    if px[x]:
      x0=x
      while x<M.shape[1] and px[x]: x+=1
      if x-x0>80: cols.append((x0,x))
    x+=1
  print(nome,'colunas',cols)
  for ci,(x0,x1) in enumerate(cols):
    C=M[:,x0:x1]; w=C.sum(1); ys=np.where(w>0)[0]; yt,yb=ys[0],ys[-1]; h=(yb-yt)/5
    lim=[yt]
    for k in range(1,5):
      e=int(yt+k*h); j=np.arange(e-35,e+35); jj=j[np.argmin(w[j]+np.abs(j-e)*0.3)]; lim.append(jj)
    lim.append(yb+1)
    for ri in range(5):
      a0,a1=lim[ri],lim[ri+1]
      r=rgba[a0:a1,x0:x1].copy()
      lb,n=nd.label(r[...,3]>0,np.ones((3,3)))
      if n>1:
        szs=nd.sum(np.ones_like(lb),lb,range(1,n+1)); keep=np.isin(lb,[i+1 for i,s_ in enumerate(szs) if s_>300])
        r[...,3]=np.where(keep,r[...,3],0)
      Image.fromarray(r).save(f'pecas/{nome}_c{ri}{ci}.png')
      if ci==0: info[nome]['cab'].append([])
      info[nome]['cab'][ri].append([int(x0),int(a0)])
json.dump(info,open('p1.json','w'))
