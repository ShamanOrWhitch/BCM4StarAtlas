(function (root) {
  "use strict";
  // IDEA-079-SPRING: one damped spring without THREE/DOM.
  // push -> dip -> rebound -> rest; a follower spring lags behind (secondary motion).
  const MAX_DT = 1 / 240; // fixed small substep: same motion at 30, 60 or 144 fps
  const REST_EPS = 0.001;

  function create(options = {}) {
    return {
      value: Number(options.value) || 0,
      target: Number(options.target) || 0,
      velocity: 0,
      stiffness: options.stiffness > 0 ? options.stiffness : 180,
      damping: options.damping > 0 ? options.damping : 12,
      atRest: true
    };
  }

  function push(spring, impulse) {
    spring.velocity += Number(impulse) || 0;
    spring.atRest = false;
    return spring;
  }

  function setTarget(spring, target) {
    spring.target = Number(target) || 0;
    spring.atRest = false;
    return spring;
  }

  function step(spring, dtSeconds) {
    let left = Math.max(0, Math.min(Number(dtSeconds) || 0, 0.25));
    while (left > 0 && !spring.atRest) {
      const dt = Math.min(left, MAX_DT);
      left -= dt;
      const force = -spring.stiffness * (spring.value - spring.target) - spring.damping * spring.velocity;
      spring.velocity += force * dt;
      spring.value += spring.velocity * dt;
      if (Math.abs(spring.value - spring.target) < REST_EPS && Math.abs(spring.velocity) < REST_EPS) {
        spring.value = spring.target;
        spring.velocity = 0;
        spring.atRest = true;
      }
    }
    return spring.value;
  }

  // Secondary motion: follower chases the leader's value with its own spring.
  function follow(follower, leader, dtSeconds) {
    if (follower.target !== leader.value || !leader.atRest) setTarget(follower, leader.value);
    return step(follower, dtSeconds);
  }

  root.BCMSpringCore = Object.freeze({ MAX_DT, REST_EPS, create, push, setTarget, step, follow });
})(typeof window !== "undefined" ? window : globalThis);
