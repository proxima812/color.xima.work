import sys
from PIL import Image, ImageDraw
fs=sys.argv[2:];W=640;H=360;cols=3
rows=(len(fs)+cols-1)//cols
s=Image.new('RGB',(W*cols,H*rows))
for i,f in enumerate(fs):
    im=Image.open(f).resize((W,H));ImageDraw.Draw(im).text((8,8),f,fill='red');s.paste(im,((i%cols)*W,(i//cols)*H))
s.save(sys.argv[1])
