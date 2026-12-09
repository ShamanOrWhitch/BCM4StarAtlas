/* BCM4SA Warp rock grid rendered through the existing Three.js r128 scene. */
(function (root) {
  "use strict";

  var Core = root.BCMWarpSectorCore;
  var HOME_SECTOR_ID = "-40,30";
  var SHOT_REACH = 260;
  var SHOT_SPEED = 170;
  var SHOT_SLACK = 1.0;
  var FRAME_TRIANGLE_BUDGET = 120000;
  var DETAIL_DISTANCE = 125;
  var VIEW_STEP = 12;
  var LOD_TRIANGLES = 20;
  var MAX_DEBRIS = 64;

  function num(value, fallback) {
    var n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function create(options) {
    var c = options || {};
    var THREE = c.THREE || root.THREE;
    var scene = c.scene;
    var kinds = root.BCMSectorKinds;
    var guard = root.BCMMemoryGuard;
    if (!THREE || !Core || !kinds || !guard) throw new Error("Warp grid dependencies are missing");

    var assetBase = String(c.assetBase || "");
    var rootGroup = new THREE.Group();
    rootGroup.name = "bcm-warp-sector-window";
    rootGroup.userData.bcmWarpSectorManager = true;
    rootGroup.visible = false;
    if (scene) scene.add(rootGroup);

    var cells = new Map();
    var rocks = new Map();
    var templates = new Map();
    var templateLoads = new Map();
    var brokenRocks = guard.warpBrokenRocks();
    var sectorId = "";
    var sectorKind = "";
    var sectorSeed = 0;
    var profile = null;
    var loaderPromise = null;
    var active = false;
    var paused = false;
    var destroyed = false;
    var frameCount = 0;
    var rebuildCount = 0;
    var collisionCount = 0;
    var pendingCells = 0;
    var lastError = "";
    var retryAt = 0;
    var lastContactKey = "";
    var lastContactAt = 0;
    var previousShipWorld = null;
    var renderAnchor = null;
    var renderFar = 0;
    var rebuildDraw = true;
    var fieldTriangles = 0;
    var detailInstances = 0;
    var lodInstances = 0;
    var shipRadius = Core.DEFAULT_SHIP_RADIUS;
    var noDamage = root.location && new URLSearchParams(root.location.search).get("bcm_qa_warp_nodamage") === "1";

    var dummy = new THREE.Object3D();
    var eyeWorld = new THREE.Vector3();
    var nextAnchor = new THREE.Vector3();
    var visibleRadius = { value: Core.DEFAULT_CAMERA_FAR };
    var componentCenter = new THREE.Vector3();
    var normalWorld = new THREE.Vector3();
    var pendingBreaks = [];
    var debris = [];
    var debrisGeometry = null;
    var debrisMaterial = null;
    var shotFrom = new THREE.Vector3();
    var shotDir = new THREE.Vector3();
    var shotRock = new THREE.Vector3();

    function meshNodes(gltf) {
      var source = gltf && (gltf.scene || (Array.isArray(gltf.scenes) ? gltf.scenes[0] : null));
      if (!source || typeof source.traverse !== "function") {
        throw new Error("Asteroid GLB has no scene root");
      }
      source.updateMatrixWorld(true);
      var found = [];
      source.traverse(function (node) {
        if (node && node.isMesh && node.geometry && node.material) found.push(node);
      });
      if (found.length !== 1) {
        throw new Error("Asteroid model must contain exactly one instancing mesh");
      }
      return found;
    }

    function geometryCollisionSpheres(geometry) {
      var position = geometry && geometry.attributes && geometry.attributes.position;
      if (!position || !position.array) return [];
      var indices = geometry.index && geometry.index.array ? geometry.index.array : null;
      var spheres = Core.componentSpheresFromGeometry(position.array, indices, 1e-4);
      if (spheres.length) return spheres;

      if (typeof geometry.computeBoundingSphere === "function") geometry.computeBoundingSphere();
      var fallback = geometry.boundingSphere;
      if (!fallback) return [];
      return [{
        center: {
          x: fallback.center.x,
          y: fallback.center.y,
          z: fallback.center.z
        },
        radius: fallback.radius
      }];
    }

    function getLoader() {
      if (loaderPromise) return loaderPromise;
      if (THREE.GLTFLoader) {
        loaderPromise = Promise.resolve(new THREE.GLTFLoader());
        return loaderPromise;
      }
      loaderPromise = new Promise(function (resolve, reject) {
        var loaderUrl = String(c.gltfLoaderUrl || "");
        if (!root.document || !loaderUrl) {
          reject(new Error("Local r128 GLTFLoader URL is missing"));
          return;
        }
        var existing = root.document.querySelector(
          'script[data-bcm-r128-sector-loader="1"], script[data-bcm-r128-gltf-loader="1"]'
        );
        var script = existing || root.document.createElement("script");
        script.addEventListener("load", function () {
          if (THREE.GLTFLoader) resolve(new THREE.GLTFLoader());
          else reject(new Error("Local r128 GLTFLoader is unavailable"));
        }, { once: true });
        script.addEventListener("error", function () {
          if (script.parentNode) script.parentNode.removeChild(script);
          reject(new Error("Local r128 GLTFLoader request failed"));
        }, { once: true });
        if (!existing) {
          script.src = loaderUrl;
          script.async = true;
          script.dataset.bcmR128SectorLoader = "1";
          root.document.head.appendChild(script);
        }
      }).catch(function (error) {
        loaderPromise = null;
        throw error;
      });
      return loaderPromise;
    }

    function setRadialClip(material) {
      // A perspective far plane leaves its corners outside the streaming sphere.
      // Clip rock fragments at the same radial far distance in every camera direction.
      material.onBeforeCompile = function (shader) {
        shader.uniforms.bcmWarpRockFar = visibleRadius;
        shader.fragmentShader = "uniform float bcmWarpRockFar;\n" + shader.fragmentShader.replace(
          "#include <clipping_planes_fragment>",
          "#include <clipping_planes_fragment>\nif (length(vViewPosition) >= bcmWarpRockFar) discard;"
        );
      };
    }

    function disposeTemplate(template) {
      if (template.mesh) {
        rootGroup.remove(template.mesh);
        template.mesh.dispose();
      }
      template.geometry.dispose();
      if (template.lodMesh) {
        rootGroup.remove(template.lodMesh);
        template.lodMesh.dispose();
        template.lodMesh.geometry.dispose();
        template.lodMesh.material.dispose();
      }
      template.material.forEach(function (material) {
        Object.keys(material).forEach(function (key) {
          var texture = material[key];
          if (texture && texture.isTexture) texture.dispose();
        });
        material.dispose();
      });
    }

    function instanceMesh(file, geometry, material, lod) {
      var mesh = new THREE.InstancedMesh(geometry, material, Core.ASTEROID_FIELD_BUDGET);
      mesh.name = (lod ? "warp-rocks-lod-" : "warp-rocks-") + file;
      mesh.userData.sharedTemplate = file;
      mesh.userData.rockKeys = [];
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      return mesh;
    }

    function simpleGeometry(source) {
      source.computeBoundingBox();
      var center = source.boundingBox.getCenter(new THREE.Vector3());
      var radii = source.boundingBox.getSize(new THREE.Vector3()).multiplyScalar(0.5);
      var geometry = new THREE.IcosahedronGeometry(1, 0);
      geometry.scale(radii.x, radii.y, radii.z);
      geometry.translate(center.x, center.y, center.z);
      geometry.computeBoundingSphere();
      return geometry;
    }

    function triangleCount(geometry) {
      var count = geometry.index ? geometry.index.count : geometry.attributes.position.count;
      return Math.floor(count / 3);
    }

    function loadTemplate(file, loader) {
      return new Promise(function (resolve, reject) {
        loader.load(assetBase + file, function (gltf) {
          var template = null;
          try {
            var node = meshNodes(gltf)[0];
            var geometry = node.geometry.clone();
            geometry.applyMatrix4(node.matrixWorld);
            geometry.computeBoundingSphere();
            var material = Array.isArray(node.material) ? node.material : [node.material];
            template = { file: file, geometry: geometry, material: material, mesh: null };
            if (destroyed) {
              disposeTemplate(template);
              resolve();
              return;
            }
            var spheres = geometryCollisionSpheres(geometry);
            var bounds = geometry.boundingSphere;
            template.collisionSpheres = spheres;
            template.extent = Math.max(bounds.center.length() + bounds.radius, Core.templateExtentFromSpheres(spheres));
            if (!spheres.length || !(template.extent > 0)) throw new Error("Asteroid model has no collision volume: " + file);
            material.forEach(setRadialClip);
            var lodMaterial = new THREE.MeshStandardMaterial({
              color: material[0].color || 0x807e7d, roughness: 1, flatShading: true
            });
            setRadialClip(lodMaterial);
            template.mesh = instanceMesh(file, geometry, node.material, false);
            template.lodMesh = instanceMesh(file, simpleGeometry(geometry), lodMaterial, true);
            template.triangles = triangleCount(geometry);
            templates.set(file, template);
            rootGroup.add(template.mesh, template.lodMesh);
            if (!debrisMaterial) {
              debrisGeometry = new THREE.IcosahedronGeometry(1, 0);
              debrisMaterial = new THREE.MeshStandardMaterial({ color: 0x6e655b, roughness: 1, metalness: 0, flatShading: true });
            }
            resolve();
          } catch (error) {
            if (template) disposeTemplate(template);
            reject(error);
          }
        }, undefined, function (error) {
          reject(new Error("Unable to load asteroid model " + file + ": " + (error && error.message || "GLB load failed")));
        });
      });
    }

    function ensureTemplates(models) {
      if (Date.now() < retryAt) return;
      models.forEach(function (file) {
        if (templates.has(file) || templateLoads.has(file)) return;
        var load = getLoader().then(function (loader) {
          if (!destroyed) return loadTemplate(file, loader);
        }).catch(function (error) {
          if (destroyed) return;
          lastError = error.message;
          retryAt = Date.now() + 2000;
        }).finally(function () {
          templateLoads.delete(file);
        });
        templateLoads.set(file, load);
      });
    }

    function kindFor(x, y) {
      return Number.isFinite(x) && Number.isFinite(y) ? kinds.kindAt(x, y) : "test-asteroid";
    }

    function measureShipRadius(ship) {
      if (!ship || !ship.visual || !THREE.Box3 || !THREE.Sphere) {
        return Core.DEFAULT_SHIP_RADIUS;
      }
      try {
        ship.visual.updateMatrixWorld(true);
        var bounds = new THREE.Box3().setFromObject(ship.visual);
        var sphere = bounds.getBoundingSphere(new THREE.Sphere());
        return clamp(num(sphere.radius, Core.DEFAULT_SHIP_RADIUS), 1.0, 7.0);
      } catch (error) {
        return Core.DEFAULT_SHIP_RADIUS;
      }
    }

    function addCell(cell) {
      cell.rocks = new Set();
      cells.set(cell.key, cell);
      for (var i = 0; i < profile.count; i += 1) {
        var key = Core.rockKey(sectorId, cell, i);
        if (brokenRocks.has(sectorId, key)) continue;
        var placement = Core.rockForCell(sectorSeed, cell, i, profile);
        var template = templates.get(placement.model);
        var scale = placement.radius / template.extent;
        dummy.position.set(placement.x, placement.y, placement.z);
        dummy.rotation.set(placement.rotationX, placement.rotationY, placement.rotationZ, "XYZ");
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        var spheres = template.collisionSpheres.map(function (sphere) {
          return {
            center: new THREE.Vector3(sphere.center.x, sphere.center.y, sphere.center.z).applyMatrix4(dummy.matrix),
            radius: sphere.radius * scale
          };
        });
        var rock = {
          key: key, cell: cell, template: template, position: dummy.position.clone(), matrix: dummy.matrix.clone(),
          radius: placement.radius, hitRadius: template.geometry.boundingSphere.radius * scale, spheres: spheres, hits: 0
        };
        rocks.set(key, rock);
        cell.rocks.add(rock);
      }
      rebuildDraw = true;
      rebuildCount += 1;
    }

    function removeRock(rock) {
      rock.cell.rocks.delete(rock);
      rocks.delete(rock.key);
      rebuildDraw = true;
    }

    function removeCell(key) {
      var cell = cells.get(key);
      cell.rocks.forEach(removeRock);
      cells.delete(key);
    }

    function clearFlight() {
      pendingBreaks.length = 0;
      clearDebris();
      previousShipWorld = null;
      lastContactKey = "";
      lastContactAt = 0;
    }

    function clearDraw() {
      templates.forEach(function (template) {
        template.mesh.userData.rockKeys.length = 0;
        template.lodMesh.userData.rockKeys.length = 0;
        template.mesh.count = 0;
        template.lodMesh.count = 0;
      });
      fieldTriangles = detailInstances = lodInstances = 0;
    }

    function clearCells() {
      clearDraw();
      cells.clear();
      rocks.clear();
      pendingCells = 0;
      renderAnchor = null;
      rebuildDraw = true;
    }

    function rebuildInstances(limit) {
      clearDraw();
      var radius = renderFar + 30;
      var candidates = [];
      rocks.forEach(function (rock) {
        var distance = rock.position.distanceToSquared(renderAnchor);
        if (distance <= radius * radius) candidates.push({ rock: rock, distance: distance });
      });
      candidates.sort(function (a, b) {
        return a.distance - b.distance || a.rock.key.localeCompare(b.rock.key);
      });
      var count = Math.min(candidates.length, limit);
      // Reserve a proxy for every admitted rock and for any flying debris before promoting detail.
      var left = FRAME_TRIANGLE_BUDGET - (count + MAX_DEBRIS) * LOD_TRIANGLES;
      for (var i = 0; i < count; i += 1) {
        var item = candidates[i];
        var rock = item.rock;
        var detailCost = Math.max(0, rock.template.triangles - LOD_TRIANGLES);
        var detail = item.distance <= DETAIL_DISTANCE * DETAIL_DISTANCE && detailCost <= left;
        var mesh = detail ? rock.template.mesh : rock.template.lodMesh;
        mesh.setMatrixAt(mesh.count, rock.matrix);
        mesh.userData.rockKeys.push(rock.key);
        mesh.count += 1;
        if (detail) {
          left -= detailCost;
          detailInstances += 1;
        } else {
          lodInstances += 1;
        }
        fieldTriangles += detail ? rock.template.triangles : LOD_TRIANGLES;
      }
      templates.forEach(function (template) {
        [template.mesh, template.lodMesh].forEach(function (mesh) {
          if (!mesh.count) return;
          mesh.instanceMatrix.updateRange.offset = 0;
          mesh.instanceMatrix.updateRange.count = mesh.count * 16;
          mesh.instanceMatrix.needsUpdate = true;
        });
      });
      rebuildDraw = false;
    }

    function selectSector(frame) {
      var id = String(frame.sectorId || HOME_SECTOR_ID);
      if (id === sectorId) return false;
      clearCells();
      clearFlight();
      sectorId = id;
      sectorKind = kindFor(frame.sectorX, frame.sectorY);
      sectorSeed = Core.hashSeed(id);
      profile = kinds.KINDS[sectorKind].warpRocks;
      return true;
    }

    // IDEA-068: shots and hull impacts use the same world-space component spheres.
    function onShot(event) {
      if (destroyed || !active || paused) return;
      var d = event && event.detail;
      if (!d || !d.from || !d.dir) return;
      shotFrom.set(d.from.x, d.from.y, d.from.z);
      shotDir.set(d.dir.x, d.dir.y, d.dir.z).normalize();
      var best = null;
      rocks.forEach(function (rock) {
        var maxReach = SHOT_REACH + rock.radius + SHOT_SLACK;
        if (rock.position.distanceToSquared(shotFrom) > maxReach * maxReach) return;
        rock.spheres.forEach(function (sphere) {
          shotRock.copy(sphere.center).sub(shotFrom);
          var t = shotRock.dot(shotDir);
          if (t < 0 || t > SHOT_REACH || (best && t >= best.t)) return;
          var radius = sphere.radius + SHOT_SLACK;
          if (shotRock.addScaledVector(shotDir, -t).lengthSq() > radius * radius) return;
          best = { t: t, rockKey: rock.key };
        });
      });
      if (best) pendingBreaks.push({ rockKey: best.rockKey, wait: best.t / SHOT_SPEED });
    }

    function tell(text) {
      if (!root) return;
      if (typeof root.dispatchEvent === "function" && typeof root.CustomEvent === "function") {
        root.dispatchEvent(new root.CustomEvent("bcm:pilot-notice", { detail: { text: text, seconds: 2.5 } }));
      }
    }
    function strikeRock(rockKey) {
      var rock = rocks.get(rockKey);
      if (!rock) return;
      var size = rock.hitRadius;
      var need = size <= 3 ? 1 : size <= 4.5 ? 2 : 3;
      rock.hits += 1;
      if (rock.hits < need) {
        burst(rock.position, size * 0.35, 3);
        tell("ПОПАДАНИЕ ПО КАМНЮ · " + rock.hits + "/" + need);
        return;
      }
      removeRock(rock);
      brokenRocks.add(sectorId, rockKey);
      burst(rock.position, size, 9);
      tell("КАМЕНЬ РАЗБИТ");
    }

    function burst(at, size, pieces) {
      if (!scene) return;
      for (var i = 0; i < pieces && debris.length < MAX_DEBRIS; i += 1) {
        var piece = new THREE.Mesh(debrisGeometry, debrisMaterial);
        piece.name = "warp-rock-debris";
        var away = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
        piece.position.copy(at).addScaledVector(away, size * 0.3);
        var scale = size * (0.12 + Math.random() * 0.16);
        piece.scale.setScalar(scale);
        rootGroup.add(piece);
        debris.push({
          mesh: piece,
          scale: scale,
          life: 1.6,
          total: 1.6,
          vel: away.multiplyScalar(5 + Math.random() * 9),
          spin: new THREE.Vector3(Math.random() * 4 - 2, Math.random() * 4 - 2, Math.random() * 4 - 2)
        });
      }
    }

    function updateShots(dt) {
      for (var i = pendingBreaks.length - 1; i >= 0; i -= 1) {
        pendingBreaks[i].wait -= dt;
        if (pendingBreaks[i].wait > 0) continue;
        var key = pendingBreaks[i].rockKey;
        pendingBreaks.splice(i, 1);
        strikeRock(key);
      }
      for (var j = debris.length - 1; j >= 0; j -= 1) {
        var p = debris[j];
        p.life -= dt;
        if (p.life <= 0) {
          if (p.mesh.parent) p.mesh.parent.remove(p.mesh);
          debris.splice(j, 1);
          continue;
        }
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += p.spin.x * dt;
        p.mesh.rotation.y += p.spin.y * dt;
        p.mesh.rotation.z += p.spin.z * dt;
        p.mesh.scale.setScalar(p.scale * Math.min(1, p.life / (p.total * 0.5)));
      }
    }

    function clearDebris() {
      debris.forEach(function (p) { if (p.mesh.parent) p.mesh.parent.remove(p.mesh); });
      debris = [];
    }

    function detectCollision(ship) {
      var from = previousShipWorld || ship.position;
      if (from.distanceToSquared(ship.position) > Core.CELL_SIZE ** 2) from = ship.position;
      var best = null;
      Core.nearbyCells(cells, ship.position).forEach(function (cell) {
        cell.rocks.forEach(function (rock) {
          var radius = shipRadius + rock.radius + 0.10;
          if (!Core.sweepSphere(from, ship.position, rock.position, radius).hit) return;
          rock.spheres.forEach(function (sphere, index) {
            var combinedRadius = shipRadius + sphere.radius + 0.10;
            var result = Core.sweepSphere(from, ship.position, sphere.center, combinedRadius);
            if (!result.hit || (best && result.t >= best.result.t)) return;
            best = {
              key: rock.key + ":" + index, cell: cell.key, rockKey: rock.key, componentIndex: index,
              center: sphere.center, radius: combinedRadius, result: result
            };
          });
        });
      });
      if (!best) return null;

      var now = root.performance ? root.performance.now() : Date.now();
      var sameContact = best.key === lastContactKey && now - lastContactAt < 260;
      var normal = best.result.normal;
      normalWorld.set(normal.x, normal.y, normal.z);
      componentCenter.copy(best.center).addScaledVector(normalWorld, best.radius + 0.03);
      ship.position.copy(componentCenter);
      var normalSpeed = ship.velocity.dot(normalWorld);
      if (normalSpeed < 0) ship.velocity.addScaledVector(normalWorld, -(1 + 0.22) * normalSpeed);
      ship.velocity.multiplyScalar(0.88);

      best.force = 0;
      if (!sameContact) {
        lastContactKey = best.key;
        lastContactAt = now;
        collisionCount += 1;
        best.force = clamp(
          Math.max(Math.abs(normalSpeed), ship.velocity.length() * 0.35) / Math.max(1, num(ship.maxSpeed, 18)),
          0.24, 0.62
        );
      }
      return best;
    }

    function tick(frame) {
      if (destroyed) return null;
      var f = frame || {};
      var ship = f.ship;
      if (!scene || !ship || !ship.position || !ship.velocity) return null;
      var enteringFlight = !active && f.active;
      if (active && !f.active) {
        clearFlight();
        clearCells();
      }
      active = !!f.active;
      paused = !!f.paused;
      if (!active) {
        rootGroup.visible = false;
        return null;
      }

      var newSector = selectSector(f);
      if (enteringFlight || newSector) shipRadius = measureShipRadius(ship);
      var far = clamp(num(f.camera && f.camera.far, Core.DEFAULT_CAMERA_FAR), 1, Core.DEFAULT_CAMERA_FAR);
      visibleRadius.value = far;
      if (f.camera && f.camera.getWorldPosition) f.camera.getWorldPosition(eyeWorld);
      else eyeWorld.copy(ship.position);
      nextAnchor.set(
        Math.round(eyeWorld.x / VIEW_STEP) * VIEW_STEP,
        Math.round(eyeWorld.y / VIEW_STEP) * VIEW_STEP,
        Math.round(eyeWorld.z / VIEW_STEP) * VIEW_STEP
      );
      var moved = !renderAnchor || !renderAnchor.equals(nextAnchor) || renderFar !== far;
      if (moved) {
        if (renderAnchor) renderAnchor.copy(nextAnchor);
        else renderAnchor = nextAnchor.clone();
        renderFar = far;
        rebuildDraw = true;
      }
      if (moved || pendingCells) {
        var plan = Core.planCells(cells, renderAnchor, far);
        plan.unload.forEach(removeCell);
        if (profile.models.every(function (file) { return templates.has(file); })) {
          plan.load.forEach(addCell);
          pendingCells = 0;
          lastError = "";
        } else {
          pendingCells = plan.load.length;
          ensureTemplates(profile.models);
        }
      }
      rootGroup.visible = pendingCells === 0;

      var collision = null;
      if (rootGroup.visible && !paused) {
        updateShots(clamp(num(f.dt, 1 / 60), 0, 0.1));
        collision = detectCollision(ship);
        if (collision && collision.force > 0 && !noDamage && typeof f.onCollision === "function") {
          try { f.onCollision(collision); } catch (error) {}
        }
        if (!previousShipWorld) previousShipWorld = new THREE.Vector3();
        previousShipWorld.copy(ship.position);
        frameCount += 1;
      }

      if (rootGroup.visible && rebuildDraw) rebuildInstances(instanceLimit());
      return { collision: collision };
    }

    function instanceLimit() {
      return sectorKind === "asteroid-field" ? Core.ASTEROID_FIELD_BUDGET : Core.ROCK_BUDGET;
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      active = false;
      clearFlight();
      clearCells();
      brokenRocks.clear();
      if (typeof root.removeEventListener === "function") root.removeEventListener("bcm:ship-shot", onShot);
      if (debrisGeometry) debrisGeometry.dispose();
      if (debrisMaterial) debrisMaterial.dispose();
      if (rootGroup.parent) rootGroup.parent.remove(rootGroup);
      templates.forEach(disposeTemplate);
      templates.clear();
    }

    function snapshot() {
      return {
        active: active,
        ready: active && pendingCells === 0 && cells.size > 0,
        sectorId: sectorId,
        sectorKind: sectorKind,
        cellSize: Core.CELL_SIZE,
        loadedCells: cells.size,
        pendingCells: pendingCells,
        cells: Array.from(cells.values(), function (cell) {
          return { key: cell.key, x: cell.x, y: cell.y, z: cell.z, instanceCount: cell.rocks.size };
        }),
        instanceCount: detailInstances + lodInstances,
        instanceBudget: instanceLimit(),
        lodInstances: lodInstances,
        detailInstances: detailInstances,
        fieldTriangles: fieldTriangles + debris.length * LOD_TRIANGLES,
        triangleBudget: FRAME_TRIANGLE_BUDGET,
        frameCount: frameCount,
        rebuildCount: rebuildCount,
        collisionCount: collisionCount,
        brokenCount: brokenRocks.size(sectorId),
        lastError: lastError
      };
    }

    if (typeof root.addEventListener === "function") root.addEventListener("bcm:ship-shot", onShot);
    return {
      tick: tick,
      destroy: destroy,
      snapshot: snapshot,
      getTemplates: function () { return Array.from(templates.values()); }
    };
  }

  root.BCMWarpSectorScene = { create: create };
  root.BCMWarpSectorSceneManager = root.BCMWarpSectorSceneManager || null;
  root.BCMWarpSectorSceneFrame = function (frame) {
    if (!root.BCMWarpSectorSceneManager) {
      if (!frame || !frame.active || frame.paused) return null;
      root.BCMWarpSectorSceneManager = create({
        THREE: frame.THREE,
        scene: frame.scene,
        assetBase: frame.assetBase || (root.BCMMiniSimConfig && root.BCMMiniSimConfig.warpSectorAssetBase) || "",
        gltfLoaderUrl: frame.gltfLoaderUrl || (root.BCMMiniSimConfig && root.BCMMiniSimConfig.gltfLoaderUrl) || ""
      });
    }
    return root.BCMWarpSectorSceneManager.tick(frame);
  };
  root.BCMWarpSectorSceneDestroy = function () {
    if (!root.BCMWarpSectorSceneManager) return;
    root.BCMWarpSectorSceneManager.destroy();
    root.BCMWarpSectorSceneManager = null;
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
