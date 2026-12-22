using System;
using UnityEngine;

namespace Acre
{
    public sealed partial class Village
    {
        // -acreShots <folder> -acreCheck 200. No campaign progress is saved.
        void CheckPlacement(){
            void Require(bool ok,string label){
                if(!ok)throw new InvalidOperationException("Placement check failed: "+label);
            }
            void Point(string key,int x,int z,bool expected){
                if(tool?.key!=key)Choose(key);
                Require(tool?.key==key,"choose "+key);
                PointOnMap(map.At(x+tool.w/2+.88f,z+tool.h/2+.13f));
                Require(px==x&&pz==z,"snap "+key);
                Require(valid==expected,key+" at "+x+","+z);
            }
            void Light(float t){day=t;sky.SetTime(day);}
            void Lens(float dist,float yaw){goal.dist=cam.dist=dist;goal.yaw=cam.yaw=yaw;}
            // Change the light and camera on a different frame from Shot. HDRP
            // applies the camera exposure to the next frame's lighting.
            waitForUI=Time.realtimeSinceStartup+(check%2==0?.52f:.07f);
            try{
                Require(painted,"interface");
                switch(check++){
                    case 200:
                        Load("level1");speed=0;cycle=false;Light(.31f);
                        cam.tx=goal.tx=33;cam.tz=goal.tz=38;cam.pitch=goal.pitch=.72f;
                        Lens(19,.32f);
                        Point("road",28,38,true);erase=false;PaintRoad();
                        Point("road",28,40,true);PaintRoad();
                        Point("road",35,40,true);PaintRoad();
                        Point("road",36,40,true);waitForUI+=.7f;break;
                    case 201:
                        for(int x=28;x<=35;x++)Require(land.road[40*64+x]==1,"planned route");
                        Require(land.road[40*64+36]==0,"hover left the next tile untouched");
                        Require(world.ShowingGuide(36,40,1,1,0),"next road tile");
                        Shot("road-day.png");break;
                    case 202:Light(.71f);break;
                    case 203:Shot("road-night.png");break;
                    case 204:Point("unroad",34,40,true);break;
                    case 205:Require(world.ShowingGuide(34,40,1,1,2),"road removal");Shot("road-remove.png");break;
                    case 206:Point("road",32,34,false);Light(.31f);break;
                    case 207:Require(world.ShowingGuide(32,34,1,1,1),"blocked road");Shot("road-blocked.png");break;
                    case 208:Point("sawmill",32,38,true);break;
                    case 209:
                        Require(tool.w==3&&tool.h==2&&ghost&&ghost.gameObject.activeSelf,"six-tile model");
                        Require(world.ShowingGuide(32,38,3,2,0),"six-tile grid");
                        Shot("footprint.png");break;
                    case 210:Light(.71f);Lens(32,-.54f);break;
                    case 211:Shot("footprint-night.png");break;
                    case 212:Point("sawmill",32,39,false);break;
                    case 213:
                        Require(!ghost.gameObject.activeSelf,"no solid model over a blocked site");
                        Require(world.ShowingGuide(32,39,3,2,1),"blocked foundation");
                        Shot("footprint-blocked.png");break;
                    case 214:Point("road",36,40,true);Light(.37f);Lens(52,.64f);break;
                    case 215:Shot("road-far.png");break;
                    case 216:Point("sawmill",32,38,true);Lens(10,-.2f);break;
                    case 217:Shot("footprint-near.png");break;
                    case 218:Cancel();break;
                    case 219:
                        Require(!world.ShowingGuide(32,38,3,2,0),"clear guide on cancel");
                        Debug.Log("Acre placement passed");Application.Quit();break;
                    default:throw new InvalidOperationException("Start placement checks at 200");
                }
            }catch(Exception error){Debug.LogException(error);Application.Quit(1);}
        }
    }
}
