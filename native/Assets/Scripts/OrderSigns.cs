using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;
using Object=UnityEngine.Object;

namespace Acre
{
    // All the army's selection rings, cursor and confirmations in one draw.
    // Distances on the board use the same tile units as a marching order.
    sealed class OrderSigns
    {
        readonly Mesh mesh=new Mesh{name="Orders"};
        readonly Material material;
        readonly MeshRenderer renderer;
        readonly List<Vector3> positions=new List<Vector3>(1024);
        readonly List<Vector4> stamps=new List<Vector4>(1024);
        readonly List<Color> colors=new List<Color>(1024);
        readonly List<int> indices=new List<int>(1536);
        static readonly Color
            gold=new Color(1.57f,.855f,.072f,.91f), pearl=new Color(1.2f,1.26f,1.13f,.95f),
            red=new Color(1.78f,.099f,.049f,.94f), mint=new Color(.193f,1.47f,.85f,.98f);
        const float Duration=.7f;
        struct Pulse {public Vector3 position;public float time,scale;public bool hostile;}
        readonly List<Pulse> queue=new List<Pulse>(6);
        public bool Active=>queue.Count!=0;

        public OrderSigns(Transform root){
            material=new Material(Resources.Load<Shader>("Orders"));
            mesh.MarkDynamic();
            renderer=Workshop.Show(Workshop.Node("Company orders",root,Vector3.zero),
                new Workshop.Part{mesh=mesh,materials=new[]{material}});
            renderer.shadowCastingMode=ShadowCastingMode.Off;
            renderer.receiveShadows=false;
            renderer.motionVectorGenerationMode=MotionVectorGenerationMode.ForceNoMotion;
            Hide();
        }
        public void Dispose(){Object.Destroy(mesh);Object.Destroy(material);}
        public void Hide(){renderer.enabled=false;queue.Clear();}
        public void Confirm(Vector3 centre,bool hostile,float scale=1){
            queue.Add(new Pulse{position=centre,time=Time.unscaledTime,hostile=hostile,scale=scale});
        }
        void Quad(Vector3 centre,Vector3 right,Vector3 up,Color c,int shape){
            int first=positions.Count;
            if(first>=60000)return;
            void Corner(float x,float y){
                positions.Add(centre+x*right+y*up);
                stamps.Add(new Vector4(x,y,shape,shape==3?.9f:shape==0?1.52f:2.58f));
                colors.Add(c);
            }
            Corner(-1,-1);Corner(-1,1);Corner(1,1);Corner(1,-1);
            indices.Add(first);indices.Add(first+1);indices.Add(first+2);
            indices.Add(first+2);indices.Add(first+3);indices.Add(first);
        }
        public void Person(Vector3 centre,float radius,bool enemy,bool hover){
            Quad(centre,Vector3.right*radius,Vector3.forward*radius,enemy?red:hover?pearl:gold,0);
        }
        public void Point(Vector3 centre,float size){
            float phase=Time.unscaledTime*.47f;
            var axis=new Vector3(Mathf.Cos(phase),0,Mathf.Sin(phase))*size;
            Quad(centre,axis,Vector3.Cross(axis,Vector3.up),mint,1);
        }
        public void Tip(Transform camera,Vector3 p,float radius,bool hostile){
            float floatHeight=radius*(1.4f+.25f*Mathf.Sin(Time.unscaledTime*3.9f));
            Quad(p+Vector3.up*floatHeight,camera.right*radius,camera.up*radius,hostile?red:mint,3);
        }
        public void Present(float size){
            for(int i=queue.Count-1;i>=0;i--){
                var pulse=queue[i];
                float left=1-(Time.unscaledTime-pulse.time)/Duration;
                if(left<=0){queue.RemoveAt(i);continue;}
                float r=size*pulse.scale*(.485f+1.59f*left*left);
                Color c=pulse.hostile?red:gold;
                c.a*=Mathf.SmoothStep(0,1,Mathf.Min(left*4,1));
                Quad(pulse.position,r*Vector3.right,r*Vector3.forward,c,2);
            }
            renderer.enabled=positions.Count!=0;
            if(!renderer.enabled)return;
            mesh.Clear();
            mesh.SetVertices(positions);mesh.SetUVs(0,stamps);mesh.SetColors(colors);
            mesh.SetTriangles(indices,0);
            positions.Clear();stamps.Clear();colors.Clear();indices.Clear();
        }
    }
}
