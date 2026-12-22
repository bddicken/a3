using UnityEngine;

namespace Acre
{
    // Apply the whole transform. A bank can tilt a flat rock into an
    // upright one, and a tall cliff can have a very narrow base.
    public static class SceneryBounds
    {
        public static Bounds Place(Bounds local,Matrix4x4 pose){
            var e=local.extents;
            var size=new Vector3(
                Mathf.Abs(pose.m00)*e.x+Mathf.Abs(pose.m01)*e.y+Mathf.Abs(pose.m02)*e.z,
                Mathf.Abs(pose.m10)*e.x+Mathf.Abs(pose.m11)*e.y+Mathf.Abs(pose.m12)*e.z,
                Mathf.Abs(pose.m20)*e.x+Mathf.Abs(pose.m21)*e.y+Mathf.Abs(pose.m22)*e.z);
            return new Bounds(pose.MultiplyPoint3x4(local.center),2*size);
        }

        // A cast shadow can still be in frame after the rock itself
        // has left the view. Sweep to below the lowest exposed tide.
        public static Bounds IncludeShadow(Bounds box,Vector3 perMetre){
            Vector3 half=perMetre*(.5f*Mathf.Max(0,box.max.y+.68f));
            box.center+=half;
            box.extents+=new Vector3(Mathf.Abs(half.x),Mathf.Abs(half.y),Mathf.Abs(half.z));
            return box;
        }
    }
}
