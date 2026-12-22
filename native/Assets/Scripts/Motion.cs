using System;
using UnityEngine;

namespace Acre
{
    sealed partial class Actors
    {
        // Each clip contains absolute joint poses relative to the actor root.
        // Preserve the visible pose on a change of action, even when it cuts
        // across an earlier blend. No per-frame animator or bone allocations.
        struct JointPose {
            public Vector3 position,scale;
            public Quaternion rotation;
            public void Save(Transform bone) {
                position=bone.localPosition;
                rotation=bone.localRotation;
                scale=bone.localScale;
            }
            public void Sample(float[] v,int a,int b,float t) {
                position=Vector3.Lerp(new Vector3(v[a],v[a+1],v[a+2]),new Vector3(v[b],v[b+1],v[b+2]),t);
                rotation=Quaternion.Lerp(new Quaternion(v[a+3],v[a+4],v[a+5],v[a+6]),new Quaternion(v[b+3],v[b+4],v[b+5],v[b+6]),t);
                scale=Vector3.Lerp(new Vector3(v[a+7],v[a+8],v[a+9]),new Vector3(v[b+7],v[b+8],v[b+9]),t);
            }
            public void Blend(in JointPose old,float weight) {
                position=Vector3.Lerp(position,old.position,weight);
                rotation=Quaternion.Lerp(rotation,old.rotation,weight);
                scale=Vector3.Lerp(scale,old.scale,weight);
            }
            public void Apply(Transform bone) {
                bone.SetLocalPositionAndRotation(position,rotation);
                bone.localScale=scale;
            }
        }
        sealed partial class Person {
            public int id;
            public string kind;
            public int team;
            public bool soldier,preview,alternate;
            public JointPose[] outgoing;
            public float transition,mix,priorAtk,gait,trigger,rate=1;
            public float forcedFrame=-1,move,updateTime,restUntil;
            public float previousFrame,currentFrame;
            public bool began;
            public void Change(Workshop.Clip next,float fade,float start=0) {
                if(clip==next)return;
                transition=clip==null||String.IsNullOrEmpty(lod)?0:fade;
                if(transition>0){
                    outgoing??=new JointPose[bones.Length];
                    for(int i=0;i<bones.Length;i++)outgoing[i].Save(bones[i]);
                }
                mix=transition;
                clip=next;elapsed=start;
                began=true;currentFrame=start*24;
                previousFrame=currentFrame;
            }
        }
        static bool Heavy(string carry)=>carry=="stone"||carry=="coal"||carry=="iron"||carry=="ore"||carry=="goldore";
        static string Exchange(string action,string goods){
            if(action!="take"&&action!="putdown"||string.IsNullOrEmpty(goods)||hug.Contains(goods))return action;
            if(goods=="grain"||goods=="flour")return action=="take"?"takeSack":"setSack";
            return action=="take"?"takeTimber":"setTimber";
        }
        static void SettleParcel(Person a,float progress){
            var clip=a.clip.name;
            bool take=clip=="take"||clip=="takeSack"||clip=="takeTimber";
            bool drop=clip=="putdown"||clip=="setSack"||clip=="setTimber";
            bool pickup=clip=="pickup";
            if(!take&&!drop&&!pickup){
                a.load.localScale=Vector3.one;a.load.localPosition=Vector3.zero;
                return;
            }
            // Terrain contact is at the sole plane, independent of the
            // parcel's thickness or the angle of the carrier's shoulders.
            var socket=a.load.parent;
            var up=Quaternion.Inverse(socket.localRotation)*Vector3.up;
            var direction=Vector3.Scale(up,socket.localScale);
            var extent=Vector3.Scale(direction,a.parcel.extents);
            float radius=Mathf.Abs(extent.x)+Mathf.Abs(extent.y)+Mathf.Abs(extent.z);
            float centre=socket.localPosition.y+Vector3.Dot(direction,a.parcel.center);
            float touch=drop?Ease((progress-.25f)/.294f):1-Ease((progress-.49f)/.27f);
            float amount=drop?1-Ease((progress-.67f)/.262f):pickup?1:Ease(progress/.198f);
            float lift=(radius*amount+.004f-centre)*touch;
            a.load.localScale=Vector3.one*amount;
            a.load.localPosition=a.parcel.center*(1-amount)+new Vector3(up.x/socket.localScale.x,
                up.y/socket.localScale.y,up.z/socket.localScale.z)*lift;
        }
        static string CarryAction(string key,bool rest) {
            if(hug.Contains(key))return rest?"restLoad":Heavy(key)?"lift":"tote";
            if(key=="flour"||key=="grain")return rest?"restSack":"sack";
            return rest?"restLog":"haul";
        }
        static bool Striding(string name)=>name=="walk"||name=="run"||name=="charge"||name=="greet";
        static bool Offence(string name)=>name=="fight"||name=="cut";
        void Direct(Entity e,Person a,float distance,float dt){
            bool laden=!string.IsNullOrEmpty(e.carry);
            bool walking=Striding(e.anim);
            float speed=dt>.0001f?distance/dt:0;
            float fade=.15f;
            string next=e.anim;
            var playing=a.clip;
            string now=playing?.name;
            bool busy=playing!=null&&playing.once&&a.elapsed*24<playing.frames-1;
            a.forcedFrame=-1;
            a.move=walking?Mathf.Min(distance,.47f*Size):0;
            if(e.anim=="die"){
                a.forcedFrame=e.deadT*24;fade=.074f;
            }else if(e.hurt>.114f){
                next="flinch";a.forcedFrame=(.5f-e.hurt)*24;fade=.043f;
            }else if(e.block>.13f&&(!Offence(next)||e.atk<.37f||e.atk>.82f)){
                next="parry";a.forcedFrame=(.45f-e.block)*24;fade=.054f;
            }else if(e.anim=="fight"){
                if(e.timed&&e.atk+.56f<a.priorAtk)a.alternate=!a.alternate;
                if(a.alternate&&(e.kind=="swordsman"||e.kind=="militia"||e.kind=="axeman"))next="cut";
                fade=Offence(now)?.087f:.128f;
                if(e.timed)a.forcedFrame=Mathf.Clamp01(e.atk)*Find(a.model,next).frames;
            }else if(!string.IsNullOrEmpty(e.exchange)||e.anim=="pickup"){
                next=Exchange(e.anim,e.exchange);
                a.forcedFrame=Mathf.Clamp01(e.elapsed/(next=="pickup"?1:.8f))*(Find(a.model,next).frames-1);
            }else if(e.plot>0){
                // Rejoin the exact cut or gathering pose on a restored game.
                a.forcedFrame=Mathf.Max(0,e.elapsed)*24;
            }else if(laden&&(walking||next=="idle")){
                next=CarryAction(e.carry,!walking);
            }else if(walking&&!a.soldier){
                if(now=="greet"&&busy)next="greet";
                else if(e.anim=="run"||speed>(now=="run"?1.48f:1.62f))next="run";
                else next="walk";
            }else if(next=="idle"||next=="cheer"){
                if(now=="flourish"&&busy)next="flourish";
                else if(now=="wave"&&busy&&next=="idle")next="wave";
            }else if(next=="fish"&&(now!="fish"&&(now!="cast"||busy))){
                next="cast";
            }
            a.priorAtk=e.atk;
            var clip=Find(a.model,next);
            if(a.clip!=clip){
                float start=next=="idle"?(e.id*.7919f)%4.93f:next=="cheer"?(e.id*.1187f)%.361f:0;
                a.Change(clip,fade,start);
            }
        }
        void Pose(Person a,float step,float distance){
            var clip=a.clip;
            if(clip==null)return;
            float n=clip.frames;
            a.previousFrame=a.currentFrame;
            a.elapsed+=step;
            if(a.forcedFrame>=0&&!a.preview)a.elapsed=a.forcedFrame/24;
            else if(clip.length>0&&!a.preview&&!clip.once){
                a.gait+=a.move/Mathf.Max(.04f,clip.length*(Size/1.8f));
                a.gait-=Mathf.Floor(a.gait);
                a.elapsed=a.gait*n/24;
            }
            a.move=0;
            float frame=a.elapsed*24;
            a.currentFrame=frame=clip.once?Mathf.Min(frame,n-1):Mathf.Repeat(frame,n);
            a.mix=Mathf.Max(0,a.mix-step);
            string label=distance<196?"main":distance<1120?"far":"tiny";
            bool changed=label!=a.lod;
            if(changed){
                a.lod=label;
                var p=a.model.parts[label];a.skin.sharedMesh=p.mesh;a.skin.sharedMaterials=p.materials;
                a.skin.localBounds=new Bounds(new Vector3(0,.437f,0),new Vector3(1.72f,1.91f,2.39f));
            }
            if(!changed&&!a.preview&&(!a.skin.isVisible||distance>730&&(Time.frameCount+a.id)%2!=0)){
                a.began=false;
                return;
            }
            float blend=a.mix<=0?0:Mathf.SmoothStep(0,1,a.mix/a.transition);
            int stride=a.bones.Length*10;
            int p1=(int)frame*stride,p2=(((int)frame+1)%clip.frames)*stride;
            float t=frame-(int)frame;
            var pose=new JointPose();
            for(int i=0;i<a.bones.Length;i++,p1+=10,p2+=10){
                pose.Sample(clip.poses,p1,p2,t);
                if(blend>0)pose.Blend(in a.outgoing[i],blend);
                pose.Apply(a.bones[i]);
            }
            if(a.load)SettleParcel(a,frame/(n-1));
            Cue(a,step,distance);
            a.began=false;
        }
    }
}
