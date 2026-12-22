using UnityEngine;
using System;
using System.Linq;
using System.IO;
namespace Acre.Editor
{
    public static class Check
    {
        static void Require(bool value,string label){
            if(!value)throw new InvalidOperationException("Native simulation check failed for "+label);
        }
        static void CheckExploration(){
            const int row=32*64;
            var seen=new int[64*64];
            var pixels=new Color32[seen.Length];
            void Reveal(int width){
                for(int i=0;i<seen.Length;i++)if(i%64<width)seen[i]=1;
            }
            Reveal(32);
            var map=new ExplorationMask(seen);
            var slow=new ExplorationMask(seen);
            pixels[row+24]=new Color32(17,33,71,0);
            map.Advance(0,pixels);
            Require(pixels[row+24].Equals(new Color32(17,33,71,255))&&pixels[row+63].a==0,
                "loaded exploration preserves climate and never wraps rows");
            // Follow a straight edge from the fully lit interior into black.
            for(int x=25;x<=35;x++)Require(pixels[row+x].a<pixels[row+x-1].a,"feathered frontier");
            Require(pixels[row+27].a<230&&pixels[row+32].a>20&&pixels[row+35].a==0,"wide fade to black");
            Require(!map.Advance(.1f,pixels),"settled exploration");

            Reveal(40);
            map.Discover(seen);
            slow.Discover(seen);
            var other=new Color32[pixels.Length];
            for(int i=0;i<15;i++){
                byte previous=pixels[row+36].a;
                map.Advance(1/60f,pixels);
                Require(pixels[row+36].a>=previous,"exploration never retreats");
            }
            for(int i=0;i<6;i++)slow.Advance(1/24f,other);
            int halfway=pixels[row+36].a;
            Require(halfway>0&&halfway<255,"gradual discovery");
            Require(Math.Abs(halfway-other[row+36].a)<=1,"frame-rate independent discovery");
            Reveal(44);
            map.Discover(seen);
            map.Advance(0,pixels);
            Require(pixels[row+36].a==halfway,"continuous discovery during a march");
            map.Advance(2,pixels);
            Require(pixels[row+36].a==255&&pixels[row+54].a==0&&!map.Advance(.1f,pixels),"permanent discovery");

            // A campaign hint reveals only a 3.5-tile circle in the dark.
            for(int i=0;i<seen.Length;i++){
                int x=i%64-32,z=i/64-32;
                seen[i]=x*x+z*z<=3.5f*3.5f?1:0;
            }
            new ExplorationMask(seen).Advance(0,pixels);
            Require(pixels[row+32].a>=145&&pixels[row+32].a>pixels[row+35].a&&pixels[row+40].a==0,
                "small revealed clues remain visible");
        }
        static void CheckAutoQuality(){
            var detail=new AutoQuality();
            int Play(int seconds,int fps){
                int changes=0;
                for(int i=0;i<seconds*fps;i++){
                    if(detail.Advance(1f/fps))changes++;
                    Require(detail.Current.terrain>=2,"Auto keeps meadow cover");
                }
                return changes;
            }
            Require(Play(5,60)==0&&!detail.Advance(2),"startup and switching apps");
            Require(Play(1,24)==0&&Play(6,60)==0,"brief hitch preserves detail");
            Require(Play(5,24)==1&&detail.Current==(4,4,4,3),"lower resolution first");
            Require(Play(25,50)==0,"stable frame times hold current settings");
            Require(Play(40,24)==5&&detail.Current==(1,2,2,2),"sustained battle load");
            Require(Play(12,60)==1&&detail.Current==(2,2,3,3),"restore lighting and smoothing");
            Require(Play(65,60)==5&&detail.Current==(5,4,4,3),"full detail after recovery");
            Play(32,25);
            detail.Reset();
            Require(detail.Current==(5,4,4,3)&&Play(3,24)==0,"fresh mission starts at full detail");
        }
        static void CheckSurf(){
            var shape=new Bounds(new Vector3(1,.4f,-.3f),new Vector3(3,.25f,1));
            var tilted=Matrix4x4.TRS(new Vector3(18,.4f,-30),Quaternion.Euler(59,-77,-32),new Vector3(2,1,.8f));
            var bounds=SceneryBounds.Place(shape,tilted);
            var shadow=SceneryBounds.IncludeShadow(bounds,new Vector3(3,-1,2));
            bounds.Expand(.0001f);
            for(int i=0;i<8;i++){
                var corner=shape.center+Vector3.Scale(shape.extents,new Vector3((i&1)*2-1,(i&2)-1,(i&4)/2-1));
                var v=tilted.MultiplyPoint3x4(corner);
                Require(bounds.Contains(v)&&shadow.Contains(v),"a tilted rock stays in its draw bounds");
                if(v.y>=0)Require(shadow.Contains(v+new Vector3(3,-1,2)*v.y),"off-camera shadow reaches the water");
            }
            var left=new Vector3(-1,-1,0);var right=new Vector3(1,-1,0);var summit=new Vector3(0,1,0);
            Require(Reef.Cut(left,summit,right,out var p,out var q)&&Mathf.Abs(p.y-.051f)<.00001f&&
                Mathf.Abs(p.x+q.x)<.00001f&&p.x<-.47f,"rock profile across sea level");
            Require(!Reef.Cut(left,right,Vector3.down,out _,out _),"submerged rock face");
            // A new pier beside an existing reef must not restart or
            // erase its spray. Demolition removes only the wooden outline.
            var slab=new Mesh{vertices=new[]{left,right,summit},triangles=new[]{0,1,2}};
            try{
                using var chart=new Reef();
                var rock=Matrix4x4.Translate(new Vector3(9,0,-12));
                var jetty=Matrix4x4.Translate(new Vector3(14,0,-12));
                chart.Collect(slab,new System.Collections.Generic.List<Matrix4x4>{rock});
                Require(chart.Publish()&&chart.Ledges.Count==1,"stone at sea level");
                var mask=Shader.GetGlobalTexture("_AcreReef") as Texture2D;
                Color Foot(float x)=>mask.GetPixelBilinear(x/224f,12/224f);
                Require(mask&&Foot(9).r>.84f&&Foot(14).g==0,"bare reef");
                chart.Pile(slab,jetty);
                Require(chart.PublishTimbers()&&Foot(14).g>.77f&&Foot(9).r>.84f&&chart.Ledges.Count==1,
                    "independent dock eddies");
                chart.Pile(slab,jetty);
                Require(!chart.PublishTimbers(),"stationary dock keeps existing footprint");
                Require(chart.PublishTimbers()&&Foot(14).g==0&&Foot(9).r>.84f,"remove dock without losing reef");
                var overlap=Matrix4x4.Translate(new Vector3(10,0,-12));
                chart.Collect(slab,new System.Collections.Generic.List<Matrix4x4>{overlap,rock});
                Require(chart.Publish()&&chart.Traced==3&&chart.Ledges.Count==2&&Foot(10).r>.84f,
                    "revealing one more rock reuses the original waterline");
                chart.Collect(slab,new System.Collections.Generic.List<Matrix4x4>{rock});
                Require(chart.Publish()&&chart.Traced==3&&chart.Ledges.Count==1&&Foot(10).r<.83f&&Foot(9).r>.84f,
                    "removing one overlapping rock preserves its neighbour");
                Require(chart.Publish()&&Foot(9).r==0&&chart.Ledges.Count==0,"no spray left on an empty coast");
            }finally{UnityEngine.Object.DestroyImmediate(slab);}
            // Sample a ray into the sea. A crest four metres out must
            // reach this bank later, with a visible ebb between sets.
            var near=new SurfPoint(32,27,0,1,false);
            var far=new SurfPoint(32+4/3.5f,27,4,1,false);
            var sheltered=new SurfPoint(32,27,0,0,false);
            float previousNear=near.Sample(0).age,previousFar=far.Sample(0).age;
            float lastFar=-1,low=1,high=-1;
            int breaks=0;
            for(int i=1;i<24*30;i++){
                float t=i/30f;
                var beach=near.Sample(t);
                var pond=sheltered.Sample(t);
                Require(pond.rise==0&&pond.energy==0&&pond.tilt==0,"no breaking wave in a closed pool");
                float a=beach.age,b=far.Sample(t).age;
                if(previousFar<0&&b>=0)lastFar=t;
                if(previousNear<0&&a>=0&&lastFar>=0){
                    Require(t-lastFar>.45f&&t-lastFar<4.67f,"incoming breaker travel");
                    breaks++;
                }
                low=Mathf.Min(low,beach.rise);high=Mathf.Max(high,beach.rise);
                previousNear=a;previousFar=b;
            }
            Require(breaks>=3&&low<-.054f&&high>.16f,"multiple swells and receding water");
            var field=new SurfField();
            float D(float x,float z)=>field.Distance[SurfField.Index(x,z)];
            field.Survey((x,z)=>(x+z-61.125f)*.15f);
            for(int i=-9;i<=7;i++){
                float x=30+.25f*i,z=31+.25f*i;
                float expected=(61.125f-x-z)*3.5f/Mathf.Sqrt(2);
                Require(Mathf.Abs(D(x,z)-Mathf.Max(-4,expected))<.0001f,"diagonal intertidal contour");
            }
            var atlas=field.Atlas[SurfField.Index(30,31)];
            Require(atlas.g<54&&atlas.b>201&&atlas.a>171,"incoming swell approaches a diagonal beach");
            field.Survey((x,z)=>Mathf.Min((x-32)*.2f,((x-37)*(x-37)+(z-36)*(z-36)-11)*.04f));
            Require(field.Exposure(37,36)==0&&field.Exposure(33.75f,36)==0,"sheltered pond has no ocean breakers");
            Require(D(37,36)>10&&D(34,31)<-3&&field.Exposure(31.75f,36)>.66f,"sea separated by a narrow bank");
            field.Survey((x,z)=>-1);
            Require(D(32,32)==SurfField.SeaLimit&&field.Exposure(32,32)==1,"open sea");
            field.Survey((x,z)=>1);
            Require(D(32,32)==-SurfField.SandLimit&&field.Exposure(32,32)==0,"dry ground after terrain change");
        }
        public static void Run()
        {
            CheckExploration();
            CheckAutoQuality();
            CheckSurf();
            using var game=new Simulation();
            var names=new[]{"town","battle","siege"}.Concat(game.Missions);
            foreach(var name in names){
                var map=game.Start(name);
                var frame=game.Step(.1f,-1);
                Require(map.heights.Length==4225&&frame.land.road.Length==4096&&frame.people.Length>0,name);
                foreach(var building in frame.buildings.GroupBy(b=>b.kind).Select(g=>g.First())){
                    var info=game.Step(0,building.id).info;
                    Require(info?.actions!=null&&!string.IsNullOrEmpty(info.name),name+" "+building.kind);
                }
                map.cam.tx=21.125f;
                var restored=game.Start(name,game.Save(map.cam));
                var loaded=game.Step(0,-1);
                Require(restored.cam.tx==21.125f&&loaded.people.Length==frame.people.Length,"restore "+name);
                Require(loaded.land.seen.SequenceEqual(frame.land.seen),"restore exploration "+name);
            }
            game.Start("level1");
            Require(!game.Send(new Order{op="build",key="keep",x=32,z=34}),"locked building");
            bool built=false;
            for(int z=32;z<44&&!built;z++)for(int x=27;x<42&&!built;x++)
                built=game.Send(new Order{op="build",key="woodcutter",x=x,z=z});
            Require(built,"woodcutter");
            int id=game.LastBuilding;
            var finished=game.Step(120,id);
            Require(finished.goals[0].done&&finished.info.actions.Any(a=>a.op=="demolish"),"finished site");
            Require(game.Send(new Order{op="demolish",id=id}),"demolition");
            var path=Path.Combine(Application.temporaryCachePath,"acre-check-"+Guid.NewGuid()+".json");
            try{
                Village.WriteSave(path,game.Save());
                game.Step(.05f,-1);
                Village.WriteSave(path,game.Save());
                game.Start("level1",File.ReadAllText(path));
                Require(game.Step(0,-1).goals[0].done,"latched objective");
            }finally{File.Delete(path);File.Delete(path+".new");}
            game.Start("battle");
            var army=game.Step(0,-1).squads;
            Require(game.Send(new Order{op="split",ids=new[]{army[0].id}}),"split");
            Require(game.Step(.05f,-1).squads.Length==army.Length+1,"new squad");
            game.Start("level14");
            var start=game.Step(0,-1);
            var rider=start.people.First(a=>a.team==0&&a.kind=="dragon");
            Require(start.land.seen!=null&&rider.pose.turns.Length>0,"initial aerial view");
            Require(game.Send(new Order{op="move",target=-1,id=-1,ids=new[]{rider.squad},x=15.1f,z=30.62f}),"crossing the strait");
            Land region=start.land;
            bool beat=false;
            for(int i=0;i<80;i++){
                var step=game.Step(.1f,-1);
                if(step.land?.seen!=null)region=step.land;
                foreach(var stroke in step.impacts.Where(v=>v.kind=="wing"&&v.id==rider.id)){
                    Require(region.Known((int)stroke.x+64*(int)stroke.z),"wingbeat visibility");
                    Require(step.cues.Any(c=>c.name=="wing"&&c.gain==stroke.progress),"wingbeat sound");
                    if(stroke.flyY<5)beat=true;
                }
            }
            Require(beat,"low flight across water");
            Debug.Log("JavaScriptCore and C# smoke test passed");
        }
    }
}
