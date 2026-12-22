using System;
using System.IO;
using System.Linq;
using UnityEngine;

namespace Acre
{
    public sealed partial class Village
    {
        // Scripted camera takes use the ordinary simulation, lighting and
        // renderer. This path is opt-in and shares the save guard of -acreShots.
#pragma warning disable CS0649
        [Serializable] sealed class Take {
            public string map,name,follow,model,action,item,build;
            public int siteX,siteZ,demolish,demolishAt;
            public Order[] orders;
            public int frames,team,variant;
            public float x,z,dist,pitch,yaw,lift,day,advance,rate;
            public float dx,dz,turn,zoom,tilt,rise,riseStart,riseEnd;
            // `on`: carry on in the world the take before this one left.
            public bool automatic,front,on;
            // Ships shown as chosen, with their marks on the water.
            public int[] chosen;
            public float phase,turnModel;
        }
        [Serializable] sealed class Film {
            public Take[] takes;
            public int fps,warmup,every;
            public bool audio,dry;
        }
#pragma warning restore CS0649
        Film film;
        bool timeTakes;
        int takeIndex,filmTick,followId,sailId,workId;
        bool FilmStart(){
            var path=Option("-acreFilm");
            if(capture==null||path==null)return false;
            film=JsonUtility.FromJson<Film>(File.ReadAllText(path));
            if(film.takes==null||film.takes.Length==0)throw new InvalidDataException("No camera takes");
            timeTakes=Array.IndexOf(Environment.GetCommandLineArgs(),"-acreTimings")>=0;
            Time.captureFramerate=Mathf.Clamp(film.fps,24,60);
            if(film.audio){
                soundTake=new FilmSound();
                audioBus.enabled=true;audioBus.music=!film.dry;
            }
            hide=true;cycle=false;
            BeginTake();
            return true;
        }
        void BeginTake(){
            var t=film.takes[takeIndex];
            if(!ValidName(t.map)||string.IsNullOrEmpty(t.name)||Path.GetFileName(t.name)!=t.name)
                throw new InvalidDataException("Invalid camera take");
            if(scenario!=t.map||!t.on&&(t.automatic||t.advance>0||!string.IsNullOrEmpty(t.build)||t.demolish!=0||t.orders?.Length>0))Load(t.map);
            filmTick=-Math.Max(film.warmup,5);
            if(t.automatic)Army("auto");
            actors.SkipEffects=true;
            workId=t.demolish;
            if(t.orders!=null)foreach(var cmd in t.orders){
                if(!rules.Send(cmd))throw new InvalidOperationException("Invalid order in "+t.name);
                Step(0);
            }
            if(!string.IsNullOrEmpty(t.build)){
                if(!rules.Send(new Order{op="build",key=t.build,x=t.siteX,z=t.siteZ}))
                    throw new InvalidOperationException("Invalid site for "+t.name);
                if(t.demolish<0)workId=rules.LastBuilding;
                Step(0);
            }
            for(float left=t.advance;left>.00001f;left-=.1f)Step(Mathf.Min(.1f,left));
            actors.SkipEffects=false;
            squads.Clear();if(t.chosen!=null)squads.AddRange(t.chosen);
            focusLift=t.lift;day=t.day;sky.SetTime(day);speed=t.rate;
            // Ships are followed by `variant`, the first of the kind being 0.
            bool sails=Actors.IsShip(t.follow);
            sailId=sails?frame.ships.Where(e=>e.kind==t.follow&&e.team==t.team).ElementAt(t.variant).id:-1;
            followId=sails||string.IsNullOrEmpty(t.follow)?-1:frame.people.First(e=>e.kind==t.follow&&e.team==t.team).id;
            actors.PreviewTake(t.model,t.action,t.team,t.variant,t.x,t.z,t.turnModel,t.phase,t.item);
            soundTake?.Begin(Path.Combine(capture,t.name+".wav"));
            Debug.Log($"Acre take {t.name} at {frame.time:F3}");
        }
        Vector3 lastHull;
        void PositionFilm(){
            var t=film.takes[takeIndex];
            if(filmTick>=Math.Max(1,t.frames)){
                if(takeIndex+1==film.takes.Length){
                    if(filmTick>=t.frames+5)Application.Quit();
                    return;
                }
                takeIndex++;BeginTake();t=film.takes[takeIndex];
            }
            if(workId>0&&filmTick==t.demolishAt){
                if(!rules.Send(new Order{op="demolish",id=workId}))
                    throw new InvalidOperationException("Invalid demolition in "+t.name);
                refresh=true;
            }
            float u=Mathf.Clamp01((float)filmTick/Math.Max(1,t.frames-1));
            var actor=followId<0?null:Array.Find(frame.people,p=>p.id==followId);
            var anchor=actor!=null?actors.Position(actor,0):Vector3.zero;
            var hull=sailId<0?null:Array.Find(frame.ships,s=>s.id==sailId);
            if(hull!=null)anchor=new Vector3(hull.x,0,-hull.z);
            else if(sailId>=0)anchor=lastHull;
            lastHull=anchor;
            if(t.rise!=0)focusLift=t.lift+t.rise*Mathf.SmoothStep(0,1,Mathf.InverseLerp(t.riseStart,t.riseEnd>0?t.riseEnd:1,u));
            if(actor?.kind=="dragon")focusLift=t.lift+actor.flyY-Mathf.Max(0,map.Height(actor.x+t.x,actor.z+t.z));
            cam.tx=anchor.x+t.x+u*t.dx;
            cam.tz=-anchor.z+t.z+u*t.dz;
            cam.yaw=t.yaw+u*t.turn+(!t.front?0:actor!=null?actor.dir:hull!=null?hull.dir:0);cam.pitch=t.pitch+u*t.tilt;cam.dist=t.dist+t.zoom*u;
        }
        void RecordFilm(){
            var t=film.takes[takeIndex];
            bool keep=filmTick>=0&&filmTick<Math.Max(1,t.frames);
            if(filmTick==t.frames-1)Debug.Log($"Acre cut {t.name} at {frame.time:F3}, result {Winner}");
            soundTake?.Mix(keep);
            // A sparse take can measure the same camera path in two builds.
            // Let the first still finish writing before the 120-frame sample.
            if(timeTakes&&t.frames>=133&&film.every>132){
                if(filmTick==12)study=new FrameStudy();
                else if(study!=null){
                    study.Next();
                    if(filmTick==132){
                        study.Report();study=null;
                        Debug.Log($"Acre scenery {t.name}: {world.Submitted} of {world.Placed} scattered instances");
                    }
                }
            }
            if(keep&&filmTick%Math.Max(film.every,1)==0){
                var file=t.frames<2?t.name:t.name+filmTick.ToString("D4");
                ScreenCapture.CaptureScreenshot(Path.Combine(capture,file+".png"));
            }
            filmTick++;
        }
    }
}
