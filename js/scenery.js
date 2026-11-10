function hash(x, y, salt) {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(salt, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return (n ^ (n >>> 16)) >>> 0;
}

function pick(h, shift, mod) {
  return (h >>> shift) % mod;
}

/** Procedural mini-scenery for a thick hex. No image standees. */
export function sceneryPlan(cell) {
  const realm = cell?.realm || "mortal";
  const salt = (cell?.shape || "").length * 17 + realm.length * 3;
  const h = hash(cell?.x || 0, cell?.y || 0, salt);
  if (realm === "heaven") {
    return {
      realm,
      clouds: 2 + pick(h, 0, 3),
      columns: 2 + pick(h, 5, 3),
      pool: pick(h, 9, 4) === 0,
    };
  }
  if (realm === "hell") {
    return {
      realm,
      cracks: 3 + pick(h, 0, 3),
      spires: 1 + pick(h, 5, 3),
      portal: true,
    };
  }
  return {
    realm,
    roofs: 2 + pick(h, 0, 3),
    trees: 1 + pick(h, 4, 3),
    pier: pick(h, 8, 2) === 0,
    water: true,
  };
}
