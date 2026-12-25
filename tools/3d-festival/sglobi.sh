cd /home/claude/fest; D=/home/claude/work/edno-reshenie/public/img/experiences
python3 - <<'P'
from PIL import Image
import os
S=176;im=Image.new('RGBA',(S*9,S*11));sp='/home/claude/fest/sp/'
for r,w in enumerate(['me','f1','f2','f3','st']):
    for q,a in enumerate(['0.9','2.45']):
        for c,f in enumerate([-1]+list(range(8))): im.paste(Image.open(f'{sp}{w}-{a}-{f}.png').convert('RGBA'),(c*S,(r*2+q)*S))
for c,n in enumerate(['me-pocket','st-offer']):
    if os.path.exists(sp+n+'.png'): im.paste(Image.open(sp+n+'.png').convert('RGBA'),(c*S,10*S))
im.save('/home/claude/work/edno-reshenie/public/img/experiences/s05-hora.webp',quality=88,method=6)
for a,b in(('noc','s05-koncert'),('kasno','s05-sled-koncerta')):
    f=f'/home/claude/fest/{a}.png'
    if not os.path.exists(f): f='/home/claude/fest/noc.png'
    Image.open(f).convert('RGB').save(f'/home/claude/work/edno-reshenie/public/img/experiences/{b}.webp',quality=80,method=6)
P
ls -la $D
