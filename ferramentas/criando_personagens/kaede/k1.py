import numpy as np, json
from PIL import Image
from scipy import ndimage as nd
import colorsys
B=np.asarray(Image.open('pecas/kaede_corpo.png').convert('RGBA')).astype(np.float32)
rgb=B[...,:3]/255; a=B[...,3]
mx=rgb.max(2); mn=rgb.min(2); V=mx; S=np.where(mx>0,(mx-mn)/np.maximum(mx,1e-6),0)
r,g,b=rgb[...,0],rgb[...,1],rgb[...,2]
H=np.degrees(np.arctan2(np.sqrt(3)*(g-b),2*r-g-b))%360
yy,xx=np.mgrid[:B.shape[0],:B.shape[1]]
fg=a>40
esc=fg&(V<.30)
cab=fg&~esc&((H>330)|(H<12))&(S>.35)&(V>.28)&(yy<630)
orel=((xx>55)&(xx<155)|(xx>265)&(xx<360))&(yy>92)&(yy<150)
cab&=~(orel&(S<.58)&(V>.6))
pele=fg&~esc&~cab&(((H>=9)|orel)&(H<24.5)|orel&((H>330)|(H<24.5)))&(S>.30)&(S<.8)&(V>.6)
pele=nd.binary_opening(pele,np.ones((2,2)))
lb,n=nd.label(pele); sz=nd.sum(pele,lb,range(1,n+1)); pele=np.isin(lb,[i+1 for i,v in enumerate(sz) if v>500])
flor=fg&~esc&(yy<100)&(xx>100)&(xx<175)&((S<.25)&(V>.8)|((H>30)&(H<60)&(S>.4)))
pele&=~flor; cab&=~flor
resto=fg&~esc&~cab&~pele&~flor
cls=np.zeros(B.shape[:2],np.uint8)
NOMES=['','cabelo','pele','flor','tronco','saia','meias','sapatos']
cls[cab]=1; cls[pele]=2; cls[flor]=3
creme=(S<.35)&(V>.6)
cls[resto&(yy<445)&(yy>=178)&(xx>122)&(xx<308)]=4
cls[resto&(yy>=445)&(yy<475)&creme]=4
cls[resto&(yy>=445)&(cls==0)&(yy<640)]=5
cls[resto&(yy>=640)&(yy<850)]=6
cls[resto&(yy>=850)]=7
# pele das pernas que caiu em "cabelo"? (listras avermelhadas) -> abaixo do joelho é pele
# contorno: vai para a classe vizinha mais perto
dist,ind=nd.distance_transform_edt(cls==0,return_indices=True)
viz=cls[ind[0],ind[1]]
cls=np.where(fg&(cls==0),viz,cls); cls[~fg]=0
df=nd.distance_transform_edt(~flor); cls[(cls==3)&(df>5)]=1
np.save('kcls.npy',cls)
cores=np.array([[0,0,0],[230,60,90],[240,180,120],[255,255,255],[60,90,200],[40,160,60],[200,200,40],[120,60,20]],np.uint8)
v=cores[cls]; v[~fg]=[90,200,120]
Image.fromarray(v).save('kcls.png')
