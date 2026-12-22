using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;
using Object=UnityEngine.Object;

namespace Acre
{
    sealed partial class Landscape
    {
        Mesh footprint;
        MeshRenderer guide;
        Material guidePaint;
        readonly List<Vector3> points=new List<Vector3>(400);
        readonly List<Vector2> tiles=new List<Vector2>(400);
        readonly List<int> triangles=new List<int>(2200);
        (int x,int z,int w,int h) plot;
        float[] sampled;
        public bool ShowingGuide(int x,int z,int w,int h,int state)=>
            guide&&guide.enabled&&guidePaint.shader.isSupported&&plot==(x,z,w,h)&&guidePaint.GetVector("_Plot").z==state;

        // Tile coordinates are shared by the pointer, construction orders and this
        // overlay. Follow the terrain's quarter-tile triangles, even at a bank.
        public void PlaceGuide(Entry tool,int x,int z,bool valid,bool removing,bool road){
            if(tool==null){
                if(guide)guide.enabled=false;
                return;
            }
            if(!guide){
                footprint=new Mesh{name="Placement tiles"};
                footprint.MarkDynamic();
                guidePaint=new Material(Resources.Load<Shader>("Placement"));
                guide=Workshop.Show(Workshop.Node("Survey",root,Vector3.zero),
                    new Workshop.Part{mesh=footprint,materials=new[]{guidePaint}});
                guide.shadowCastingMode=ShadowCastingMode.Off;
                guide.receiveShadows=false;
                guide.motionVectorGenerationMode=MotionVectorGenerationMode.ForceNoMotion;
            }
            guide.enabled=true;
            int w=tool.w,h=tool.h;
            guidePaint.SetVector("_Plot",new Vector4(w,h,!valid?1:removing?2:0,road?1:0));
            if(plot==(x,z,w,h)&&sampled==map.heights)return;
            plot=(x,z,w,h);sampled=map.heights;
            points.Clear();tiles.Clear();triangles.Clear();
            // One extra strip leaves room for ink outside the exact boundary.
            int stride=w*4+3;
            for(int j=-1;j<=h*4+1;j++)for(int i=-1;i<=w*4+1;i++){
                var uv=new Vector2(i*.25f,j*.25f);
                var p=map.At(x+uv.x,z+uv.y);
                p.y=Mathf.Max(0,p.y);
                int k=points.Count;
                points.Add(p);tiles.Add(uv);
                if(i<0||j<0)continue;
                triangles.Add(k-stride-1);triangles.Add(k-stride);triangles.Add(k-1);
                triangles.Add(k-stride);triangles.Add(k);triangles.Add(k-1);
            }
            footprint.Clear();
            footprint.SetVertices(points);footprint.SetUVs(0,tiles);
            footprint.SetTriangles(triangles,0);
        }
        void ReleasePlacement(){
            if(footprint)Object.Destroy(footprint);
            if(guidePaint)Object.Destroy(guidePaint);
        }
    }
}
