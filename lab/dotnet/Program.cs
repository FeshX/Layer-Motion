using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using Rigby2D;

var times = JsonSerializer.Deserialize<double[]>(File.ReadAllText(Path.Combine(args[0], "times.json")));
foreach (var name in new[] { "puppet", "turn" })
{
    var prefix = Path.Combine(args[0], name);
    var data = SkeletonJson.Read(Json.Parse(File.ReadAllText(prefix + ".json")));
    var atlas = Atlas.Parse(File.ReadAllText(prefix + ".atlas"));
    if (atlas.Pages.Count == 0 || atlas.Pages.Any(p => !File.Exists(Path.Combine(args[0], p.Name))))
        throw new InvalidDataException("Atlas page missing");
    var regions = atlas.Pages.SelectMany(p => p.Regions).Select(r => r.Name).ToHashSet();
    var frames = times.Select(t =>
    {
        var pose = new SkeletonPose(data);
        pose.SetToSetup();
        pose.Apply(0, t, 1);
        pose.UpdateWorld();
        var parts = pose.Quads().ToDictionary(q => data.Slots[q.Slot].Name, q => q.Positions);
        if (!regions.SetEquals(parts.Keys)) throw new InvalidDataException("Unexpected slot or region names");
        return parts;
    }).ToArray();
    File.WriteAllText(prefix + ".frames.json", JsonSerializer.Serialize(frames));
}
