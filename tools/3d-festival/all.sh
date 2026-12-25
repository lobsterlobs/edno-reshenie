cd /home/claude/fest
python3 scene.py out=/home/claude/fest/noc.png px=4.2 spp=34 >r1.log 2>&1; echo noc
for w in me f1 f2 f3 st; do for a in 0.9 2.45; do for f in -1 0 1 2 3 4 5 6 7; do python3 scene.py out=/home/claude/fest/sp/$w-$a-$f.png mode=person who=$w frame=$f ang=$a px=8 spp=32 >/dev/null 2>&1; done; done; echo $w; done
python3 scene.py out=/home/claude/fest/sp/st-offer.png mode=person who=st frame=-1 arms=offer ang=-0.9 px=8 spp=40 >/dev/null 2>&1
python3 scene.py out=/home/claude/fest/sp/me-pocket.png mode=person who=me frame=-1 arms=pocket ang=0.9 px=8 spp=40 >/dev/null 2>&1
python3 scene.py out=/home/claude/fest/kasno.png px=4.2 spp=34 late=1 >r2.log 2>&1; echo kasno
echo KRAY
