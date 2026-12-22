using System.Collections.Generic;
using UnityEngine;

namespace Acre
{
    sealed partial class Landscape
    {
        // A feeding lane begins at low water and runs up a clear stretch
        // of beach. Keep pairs together, out of the reeds and off the roads.
        struct Run {
            public Vector2 tip,retreat;
            public SurfPoint wave;
        }
        sealed class Sandpiper {
            public Transform root,body,head;
            public Transform[] feet=new Transform[2],wings=new Transform[2];
            public Run lane;
            public float phase;
            public bool present;
            public int lifted;
        }
        readonly Sandpiper[] flock=new Sandpiper[32];
        readonly List<Run> lanes=new List<Run>();
        readonly List<Bounds> obstructions=new List<Bounds>();

        // Slabs, driftwood and clumps of reeds often overhang the cell
        // they were rooted in. Project the whole tilted mesh onto the map.
        void BlockRun(Bounds box,Matrix4x4 pose){
            var region=SceneryBounds.Place(box,pose);
            var center=region.center;
            float w=region.extents.x+.117f,h=region.extents.z+.117f;
            obstructions.Add(new Bounds(new Vector3(center.x,0,center.z),new Vector3(w*2,1,h*2)));
        }
        bool Obstructed(Vector2 from,Vector2 to){
            var delta=to-from;
            var path=new Ray(new Vector3(from.x,0,-from.y),new Vector3(delta.x,0,-delta.y));
            foreach(var box in obstructions)
                if(box.IntersectRay(path,out float length)&&length<=delta.magnitude)return true;
            return false;
        }

        Sandpiper NewBird(int i){
            var bird=new Sandpiper{root=Workshop.Node("Sandpiper",root,Vector3.zero),phase=i*3.174f};
            var m=kit.Read(i%2==0?"sandpiper":"sandpiperGrey");
            Transform Part(string name,Transform parent,Vector3 at){
                var t=Workshop.Node(name,parent,at);
                Workshop.Show(t,m.parts[name]);return t;
            }
            bird.body=Part("main",bird.root,Vector3.up*.107f);
            bird.head=Part("head",bird.body,new Vector3(0,.049f,-.074f));
            for(int j=0;j<2;j++){
                int side=2*j-1;
                bird.wings[j]=Part(j==0?"left":"right",bird.body,new Vector3(.046f*side,.014f,0));
                bird.feet[j]=Part("foot",bird.root,new Vector3(.019f*side,.089f,0));
            }
            bird.root.localScale=Vector3.one*(i%2==0?.84f:.749f);
            bird.root.gameObject.SetActive(false);
            return bird;
        }
        void FindBeaches(Land land,bool[] used){
            foreach(var b in flock)if(b!=null)b.present=false;
            bool Clear(Vector2 p){
                if(p.x<.3f||p.x>63.7f||p.y<.3f||p.y>63.7f)return false;
                int n=(int)p.x+64*(int)p.y;
                return !used[n]&&land.Known(n)&&land.road[n]==0&&map.seams[n]==0&&map.ground[n]!=3;
            }
            for(int sector=0;sector<16;sector++){
                lanes.Clear();
                int x=16*(sector%4),z=16*(sector/4);
                for(int n=0;n<256;n++){
                    int j=(71*sector+103*n)%256;
                    var c=new Vector2(x+j%16+.5f,z+j/16+.5f);
                    int k=SurfField.Index(c.x,c.y);
                    var survey=coast.Atlas[k];
                    float d=coast.Distance[k];
                    if(survey.a<132||d< -2.22f||d>1.52f||!Clear(c))continue;
                    var up=new Vector2(127.5f-survey.g,survey.b-127.5f).normalized;
                    var across=new Vector2(up.y,-up.x);
                    var tip=c+up*((d+.381f)/3.5f);
                    float h=map.Height(tip.x,tip.y);
                    if(h<.008f||h>.062f)continue;
                    // The incoming birds run a little askew. Trace both
                    // shoulders of the lane, including their turning circle.
                    var dir=up+across*(.272f*Mathf.Sin(j*32.67f));
                    for(int step=0;step<12;step++){
                        var p=tip+.105f*step*dir;
                        if(!Clear(p)||!Clear(p+.171f*across)||!Clear(p-.171f*across))break;
                        float level=map.Height(p.x,p.y);
                        if(level<h-.005f||level>.184f)break;
                        h=level;
                        if(h<.125f||step<6)continue;
                        if(Obstructed(tip,p))break;
                        int at=SurfField.Index(tip.x,tip.y);
                        lanes.Add(new Run{tip=tip,retreat=p,wave=new SurfPoint(tip.x,tip.y,
                            coast.Distance[at],coast.Atlas[at].a/255f,false)});
                        break;
                    }
                }
                bool placed=false;
                void Set(int slot,Run lane){
                    int i=2*sector+slot;
                    var bird=flock[i]??=NewBird(i);
                    bird.lane=lane;bird.present=true;
                }
                for(int a=0;a<lanes.Count&&!placed;a++)for(int b=a+1;b<lanes.Count;b++){
                    var l=lanes[a];var r=lanes[b];
                    var gap=l.tip-r.tip;
                    if(gap.sqrMagnitude<.217f||gap.sqrMagnitude>2.43f||Vector2.Dot(gap.normalized,l.retreat-r.retreat)<.431f)continue;
                    Set(0,l);Set(1,r);placed=true;break;
                }
                if(!placed&&lanes.Count>0)Set(0,lanes[0]);
            }
        }
        void Waders(Vector3 eye,int detail){
            float now=Time.time;
            foreach(var bird in flock){
                if(bird==null)continue;
                var lane=bird.lane;
                bool visible=bird.present&&detail>=3&&Atmosphere.Night<.72f&&
                    (eye-new Vector3(lane.tip.x,0,-lane.tip.y)).sqrMagnitude<496;
                if(visible!=bird.root.gameObject.activeSelf)bird.root.gameObject.SetActive(visible);
                if(!visible){bird.lifted=0;continue;}
                // Use the same advancing crest as the spray. Bolt a little
                // before it breaks, then follow the slower retreating sheet.
                var (age,energy,_,_)=lane.wave.Sample(now);
                float t=now+bird.phase;
                age+=.076f*Mathf.Sin(1.31f*t);
                float outRun=Smooth(-.638f,.222f,age),back=Smooth(1.475f,2.962f,age);
                float travel=(outRun-back)*(.662f+.338f*energy);
                float turn=Smooth(-.987f,-.592f,age)-Smooth(1.024f,1.47f,age);
                float hurry=4*outRun*(1-outRun),walk=4*back*(1-back);
                float pace=hurry+walk;
                var axis=lane.retreat-lane.tip;
                // Bow out on the return leg so the feet follow their
                // own trail instead of stepping in the same holes twice.
                var cross=new Vector2(-axis.y,axis.x).normalized;
                float path=Mathf.PI*(outRun-back);
                float bow=(2*turn-1)*(.042f+.007f*Mathf.Sin(t+bird.phase));
                var p=lane.tip+axis*travel+cross*(bow*Mathf.Sin(path));
                var tangent=axis+cross*(Mathf.PI*bow*Mathf.Cos(path)*pace);
                float yaw=Mathf.Atan2(tangent.x,-tangent.y)*Mathf.Rad2Deg+180*turn+13*Mathf.Sin(t*2.73f);
                var foot=map.At(p.x,p.y,.002f);
                var facing=Quaternion.Euler(0,yaw,0);
                bird.root.SetLocalPositionAndRotation(foot,facing);
                float step=axis.magnitude*travel*(turn>.5f?26.37f:-26.37f)+bird.phase;
                float stride=Mathf.Sin(step)*Mathf.Sqrt(pace);
                float peck=Mathf.Pow(Mathf.Max(0,Mathf.Cos(9.43f*t+.89f*Mathf.Sin(t*2.13f))),3)*(1-turn)*(1-pace);
                float jump=.008f*hurry+.009f*Mathf.Abs(stride);
                bird.body.localPosition=Vector3.up*(.107f+jump);
                bird.body.localRotation=Quaternion.Euler(-33*peck-8*pace,0,5*stride);
                bird.head.localRotation=Quaternion.Euler(-26*peck+9*turn,26*Mathf.Sin(t*3.43f)*(1-pace),4*turn);
                for(int i=0;i<2;i++){
                    int side=2*i-1;
                    float flick=hurry*(.542f+.458f*Mathf.Sin(25*t));
                    bird.wings[i].localRotation=Quaternion.Euler(-21*flick,side*(22*flick+3*pace),side*44*flick);
                    // Keep the supporting foot on the slope throughout
                    // the stride, even when the bird turns across it.
                    var swing=Quaternion.Euler(side*38*stride,0,0);
                    var heel=swing*new Vector3(0,-.088f,-.008f);
                    float scale=bird.root.localScale.x;
                    var toe=foot+facing*(Vector3.right*(.019f*side)+heel)*scale;
                    float level=(map.Height(toe.x,-toe.z)-foot.y)/scale+.002f;
                    float lift=.027f*pace*Mathf.Max(0,side*Mathf.Cos(step));
                    bird.feet[i].SetLocalPositionAndRotation(new Vector3(.019f*side,level-heel.y+lift,0),swing);
                    if(lift>.001f)bird.lifted|=1<<i;
                    else if((bird.lifted&(1<<i))!=0){
                        bird.lifted&=~(1<<i);
                        if(pace>.14f&&(eye-toe).sqrMagnitude<214)
                            LeavePrint(toe+facing*Vector3.back*(.009f*scale),yaw,scale,now);
                    }
                }
            }
            DrawPrints(eye,now,detail);
        }
    }
}
