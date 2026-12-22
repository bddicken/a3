using System;
using UnityEngine;

namespace Acre
{
    public sealed partial class Village
    {
        // Preserve the map bearing and lens while orbiting a rider or a ship.
        // The unbounded camera belongs to the shot, not to the saved mission.
        int tracking=-1;
        CameraStart beforeFlight;
        float offset,bearing,lead,flightZoom;
        static float Wrap(float a)=>Mathf.Atan2(Mathf.Sin(a),Mathf.Cos(a));
        Entity Quarry(int squad)=>Array.Find(frame.people,e=>e.squad==squad&&e.kind=="dragon"&&e.anim!="die")
            ??Mark(Array.Find(frame.ships,s=>s.squad==squad&&s.deadT<=0));
        void Track(int squad){
            if(tracking==squad){Release();return;}
            var rider=Quarry(squad);
            if(rider==null)return;
            tracking=squad;
            beforeFlight??=new CameraStart{yaw=goal.yaw,pitch=goal.pitch,dist=goal.dist};
            bearing=rider.dir;lead=0;
            offset=Mathf.Sin(goal.yaw-bearing)>=0?1.23f:-1.23f;
            goal.dist=Mathf.Clamp(goal.dist,18,22);goal.pitch=Mathf.Min(goal.pitch,.52f);
        }
        void Release(){
            tracking=-1;
            if(beforeFlight==null)return;
            goal.yaw=beforeFlight.yaw;goal.pitch=beforeFlight.pitch;goal.dist=beforeFlight.dist;
            beforeFlight=null;
        }
        CameraStart MapView(){
            var saved=beforeFlight??goal;
            if(saved==goal&&scenicView==null)return goal;
            var angles=scenicView??saved;
            return new CameraStart{tx=goal.tx,tz=goal.tz,yaw=angles.yaw,pitch=angles.pitch,dist=saved.dist};
        }
        void Orbit(float change){
            if(tracking<0)goal.yaw+=change;else offset+=change;
        }
        void Follow(float dt){
            float h=0;
            if(tracking>=0){
                var rider=squads.Count==1&&squads[0]==tracking?Quarry(tracking):null;
                if(rider==null)Release();
                else{
                    // A broadside view keeps both ends of a breath in frame.
                    // Smooth the shortest arc across the +/- pi seam.
                    bool engaged=rider.inSight&&rider.reach<(rider.duel?14:10);
                    // The order board and build palette occupy the bottom
                    // corners. Lead a little farther horizontally to bring
                    // a low target into the gap without cropping the crest.
                    float front=rider.duel?Mathf.Min(5.5f,rider.reach*.5f):Mathf.Min(4.72f,rider.reach*.557f);
                    float adjust=1-Mathf.Exp(-dt*4);
                    lead=Mathf.Lerp(lead,engaged?front:.25f,adjust);
                    float mark=rider.inSight?rider.aimY:rider.flyY;
                    float room=rider.duel?7:Mathf.Clamp(rider.flyY-mark-1.85f,0,8);
                    flightZoom=Mathf.Lerp(flightZoom,engaged?room:0,adjust);
                    bearing+=Wrap(rider.dir-bearing)*(1-Mathf.Exp(-dt*5.4f));
                    goal.tx=rider.x+Mathf.Sin(bearing)*lead;
                    goal.tz=rider.z+Mathf.Cos(bearing)*lead;
                    goal.yaw=Wrap(bearing+offset);
                    float down=lead/Mathf.Max(7,rider.reach);
                    h=Mathf.Lerp(rider.flyY,mark,rider.duel?down:down*.848f)-Mathf.Max(0,map.Height(cam.tx,cam.tz));
                }
            }
            if(tracking<0)flightZoom*=Mathf.Exp(-dt*6);
            focusLift=Mathf.Lerp(focusLift,h,1-Mathf.Exp(-14*dt));
        }
    }
}
