import numpy as np, json, cv2, os, sys
from PIL import Image
from scipy import ndimage as nd
from t1 import O,corpo,celula,lab,rosto
OPACO={'aoi','kenichi'}
EXP=['normal','feliz','bravo','triste','surpreso']
so=sys.argv[1:] or list(O)
for n in so:
  B=corpo(n); C0=celula(n,0,0,B)
  fc,_=rosto(n,B,C0)
  if n=='kaede': fc=np.load('kcls.npy')==2; lb,_=nd.label(fc); fc=lb==lb[110,210]; fc&=np.mgrid[:fc.shape[0],:fc.shape[1]][0]<190
  yy,xx=np.mgrid[:B.shape[0],:B.shape[1]]
  cells={(ri,ci):celula(n,ri,ci,B) for ri in range(5) for ci in range(3)}
  mask=fc.copy()
  if n=='aoi':
    from skimage.morphology import convex_hull_image
    mask=convex_hull_image(fc)
    hb=cv2.cvtColor(np.clip(B[...,:3],0,255).astype(np.uint8),cv2.COLOR_RGB2HSV)
    verde=(hb[...,0]>40)&(hb[...,0]<90)&(hb[...,1]>100)&nd.binary_dilation(mask,iterations=12)
    mask|=nd.binary_dilation(verde,iterations=3)
  if n=='kenichi':
    for C in cells.values():
      hsv=cv2.cvtColor(np.clip(C[...,:3],0,255).astype(np.uint8),cv2.COLOR_RGB2HSV)
      bico=(hsv[...,0]>8)&(hsv[...,0]<30)&(hsv[...,1]>120)&(C[...,3]>200)
      lb,k=nd.label(bico)
      if k: s_=nd.sum(bico,lb,range(1,k+1)); mask|=nd.binary_dilation(lb==1+np.argmax(s_),iterations=4)
    mask=nd.binary_fill_holes(mask)
  dentro=nd.distance_transform_edt(mask)
  ramp=np.clip((dentro-2)/4,0,1)
  L=lab(B); Lb=cv2.GaussianBlur(L,(0,0),2)
  # linha que separa olhos e boca: na célula normal
  def alfa(C):
    if n in OPACO: return C[...,3]/255*ramp
    d=np.sqrt(((lab(C)-Lb)**2).sum(-1)); return np.clip((d-10)/22,0,1)*(C[...,3]/255)*ramp
  a0=alfa(cells[(0,0)]); m=a0>.5; lb,k=nd.label(m)
  sz=nd.sum(m,lb,range(1,k+1)); big=np.argsort(sz)[::-1][:2]+1
  ey=max(np.where(lb==b)[0].max() for b in big)
  fy=np.where(mask)[0]; fb=fy.max()
  abaixo=m&(yy>ey+3); my=np.where(abaixo)[0]
  ysp=int((ey+my.min())/2) if len(my) else int(ey+(fb-ey)*.35)
  if n=='kenichi': ysp=ey+2
  os.makedirs(f'tf/{n}',exist_ok=True)
  json.dump({'ysp':int(ysp)},open(f'tf/{n}/info.json','w'))
  suave=np.clip((yy-ysp+2)/4,0,1)  # 0 acima, 1 abaixo
  for (ri,ci),C in cells.items():
    a=alfa(C)
    for nome,w in (('olhos',1-suave),('boca',suave)):
      Image.fromarray(np.dstack([C[...,:3],a*w*255]).astype(np.uint8)).save(f'tf/{n}/{nome}_{EXP[ri]}_{ci}.png')
  # visual
  o=O[n]; x,y=o['p']; w_,h_=o['tam0']; s=o['s']; box=(int(x),int(y),int(x+w_*s),int(y+h_*s))
  G=Image.new('RGB',(3*230,5*230),'white')
  for ri in range(5):
    for ci in range(3):
      I=Image.new('RGBA',(B.shape[1],B.shape[0]),'white'); I.alpha_composite(Image.fromarray(B.astype(np.uint8)))
      I.alpha_composite(Image.open(f'tf/{n}/olhos_{EXP[ri]}_{ci}.png')); I.alpha_composite(Image.open(f'tf/{n}/boca_{EXP[ri]}_{ci}.png'))
      G.paste(I.crop(box).resize((230,230)),(ci*230,ri*230))
  G.save(f'tv_{n}.png'); print(n,ysp)
