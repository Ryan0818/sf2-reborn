import * as THREE from 'three';
import { CharacterId, GameRules, PlayerSettings, PlayerState, SkinId, WeaponId, WeaponSlot } from '../types';
import { getWeaponDef } from '../data/weapons';
import { buildFirstPersonArms, buildWeaponModel, BuiltWeapon } from '../graphics/weaponModels';
import { sfx } from '../audio/sfx';
import { EYE_HEIGHT_CROUCH, EYE_HEIGHT_STAND } from './physics';

export interface PlayerFireIntent {
  origin: THREE.Vector3;
  dir: THREE.Vector3;
  weaponId: WeaponId;
  skinId: SkinId;
  spreadRad: number;
  heavyMelee?: boolean;
}

export class LocalPlayerController {
  public camera: THREE.PerspectiveCamera;
  public viewmodelPivot: THREE.Group;
  private builtWeapon: BuiltWeapon | null = null;
  private currentVmKey = '';

  // Input state
  public keys = new Set<string>();
  public mouseDownLeft = false;
  public mouseDownRight = false;
  public pointerLocked = false;
  public controlsSuspended = false;
  public isTouchDevice =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0) &&
    window.matchMedia?.('(pointer: coarse)').matches !== false;
  public touchPauseMenuOpen = false;
  public touchMoveX = 0; // -1..1
  public touchMoveY = 0; // -1..1 (positive = forward)
  public touchCrouch = false;
  public touchJumpQueued = false;

  // Feel & Animation state
  public yaw = 0;
  public pitch = 0;
  private recoilKickPitch = 0;
  private recoilKickZ = 0;
  private swayX = 0;
  private swayY = 0;
  private bobTimer = 0;
  private footstepTimer = 0;
  private currentEyeHeight = EYE_HEIGHT_STAND;

  // Combat timers
  public nextFireAt = 0;
  public reloadingUntil = 0;
  private reloadMidPlayed = false;
  public boltCyclingUntil = 0;
  private boltDuration = 0;
  public scopeStartTime = 0;
  public isScoped = false;
  public previousWeapon: WeaponId | null = null;

  // F-key 360 Weapon Inspect!
  public inspectProgress = -1; // -1 = inactive, 0..1 = active
  private meleeSwingTimer = 0;
  private muzzleFlashMesh: THREE.Mesh;
  private muzzleFlashTimer = 0;

  // Callbacks
  public onFire?: (intent: PlayerFireIntent) => void;
  public onSwitchWeapon?: (weaponId: WeaponId) => void;
  public onRadioTrigger?: (group: 'Z' | 'X', key: string) => void;
  public onToggleOverlay?: (which: 'loadout' | 'admin' | 'settings' | 'chat' | 'scoreboard_on' | 'scoreboard_off') => void;
  public onRadioMenuChange?: (menu: 'Z' | 'X' | null) => void;

  public activeRadioMenu: 'Z' | 'X' | null = null;

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
    this.viewmodelPivot = new THREE.Group();
    this.camera.add(this.viewmodelPivot);

    // First-person crisp star-shaped muzzle flash
    this.muzzleFlashMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.085, 0),
      new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0.95 })
    );
    this.muzzleFlashMesh.visible = false;
    this.viewmodelPivot.add(this.muzzleFlashMesh);

    this.bindEvents();
  }

  private bindEvents(): void {
    window.addEventListener('keydown', (e) => {
      if (this.controlsSuspended) return;
      const code = e.code;

      // Tab scoreboard
      if (code === 'Tab') {
        e.preventDefault();
        this.onToggleOverlay?.('scoreboard_on');
        return;
      }

      // Radio submenu selection (Z1~Z4 / X1~X4)
      if (this.activeRadioMenu && ['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(code)) {
        const num = code.replace('Digit', '');
        this.onRadioTrigger?.(this.activeRadioMenu, num);
        this.activeRadioMenu = null;
        this.onRadioMenuChange?.(null);
        return;
      }

      if (code === 'KeyZ') {
        this.activeRadioMenu = this.activeRadioMenu === 'Z' ? null : 'Z';
        this.onRadioMenuChange?.(this.activeRadioMenu);
        return;
      }
      if (code === 'KeyX') {
        this.activeRadioMenu = this.activeRadioMenu === 'X' ? null : 'X';
        this.onRadioMenuChange?.(this.activeRadioMenu);
        return;
      }
      if (code === 'KeyB') {
        this.onToggleOverlay?.('loadout');
        return;
      }
      if (code === 'KeyP') {
        this.onToggleOverlay?.('admin');
        return;
      }
      if (code === 'KeyT' || code === 'Enter') {
        if (this.pointerLocked) {
          e.preventDefault();
          this.onToggleOverlay?.('chat');
          return;
        }
      }

      this.keys.add(code);
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Tab') {
        this.onToggleOverlay?.('scoreboard_off');
      }
      this.keys.delete(e.code);
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.pointerLocked || this.controlsSuspended) return;
      const sens = this.currentSens;
      const dx = e.movementX * 0.0021 * sens;
      const dy = e.movementY * 0.0021 * sens;
      this.yaw -= dx;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy, -1.48, 1.48);
      this.swayX = THREE.MathUtils.clamp(this.swayX - dx * 2.2, -0.05, 0.05);
      this.swayY = THREE.MathUtils.clamp(this.swayY - dy * 2.2, -0.04, 0.04);
    });

    window.addEventListener('mousedown', (e) => {
      if (!this.pointerLocked || this.controlsSuspended) return;
      if (e.button === 0) this.mouseDownLeft = true;
      if (e.button === 2) {
        this.mouseDownRight = true;
        this.handleRightClickDown();
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseDownLeft = false;
      if (e.button === 2) this.mouseDownRight = false;
    });

    window.addEventListener('contextmenu', (e) => {
      if (this.pointerLocked) e.preventDefault();
    });

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement !== null;
      if (!this.pointerLocked) {
        this.mouseDownLeft = false;
        this.mouseDownRight = false;
        this.keys.clear();
      }
    });
  }

  private currentSens = 1.0;
  private rightClickJustPressed = false;
  private handleRightClickDown(): void {
    this.rightClickJustPressed = true;
  }

  public applyTouchLook(dx: number, dy: number): void {
    if (this.controlsSuspended) return;
    const sens = this.currentSens * 1.45;
    const rx = dx * 0.0032 * sens;
    const ry = dy * 0.0032 * sens;
    this.yaw -= rx;
    this.pitch = THREE.MathUtils.clamp(this.pitch - ry, -1.48, 1.48);
  }

  public triggerTouchScope(): void {
    this.rightClickJustPressed = true;
  }

  public triggerTouchReload(): void {
    this.keys.add('KeyR');
  }

  public triggerTouchQuickSwitch(): void {
    this.keys.add('KeyQ');
  }

  public triggerTouchJump(): void {
    this.touchJumpQueued = true;
  }

  public syncViewmodel(weaponId: WeaponId, skinId: SkinId, characterId: CharacterId): void {
    const key = `${weaponId}_${skinId}_${characterId}`;
    if (this.currentVmKey === key) return;
    this.currentVmKey = key;

    if (this.builtWeapon) {
      this.viewmodelPivot.remove(this.builtWeapon.group);
    }
    const built = buildWeaponModel(weaponId, skinId);
    const w = getWeaponDef(weaponId);
    const isOneHand = w.category === 'melee' || w.category === 'grenade' || weaponId === 'throwing_knife';
    const arms = buildFirstPersonArms(characterId, isOneHand);
    built.group.add(arms);
    built.group.position.set(0.24, -0.22, -0.46);
    this.viewmodelPivot.add(built.group);
    this.builtWeapon = built;
  }

  public getMuzzleWorldPos(): THREE.Vector3 {
    const pos = new THREE.Vector3();
    if (this.builtWeapon) {
      this.builtWeapon.muzzlePoint.getWorldPosition(pos);
    } else {
      this.camera.getWorldPosition(pos);
    }
    return pos;
  }

  public getEjectionWorldPos(): THREE.Vector3 {
    const pos = new THREE.Vector3();
    if (this.builtWeapon) {
      this.builtWeapon.ejectionPoint.getWorldPosition(pos);
    } else {
      this.camera.getWorldPosition(pos);
    }
    return pos;
  }

  public triggerMuzzleFlash(colorHex: string): void {
    if (!this.builtWeapon) return;
    this.muzzleFlashMesh.position.copy(this.builtWeapon.muzzlePoint.position).add(this.builtWeapon.group.position);
    (this.muzzleFlashMesh.material as THREE.MeshBasicMaterial).color.set(colorHex);
    this.muzzleFlashMesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    this.muzzleFlashMesh.visible = true;
    this.muzzleFlashTimer = 0.045;
  }

  public getQuickScopeAccuracyRatio(weaponId: WeaponId, now: number): number {
    if (!this.isScoped) return 0;
    const w = getWeaponDef(weaponId);
    if (w.quickScopeTimeMs <= 0) return 1;
    return Math.min(1, (now - this.scopeStartTime) / w.quickScopeTimeMs);
  }

  public update(
    player: PlayerState,
    dt: number,
    settings: PlayerSettings,
    rules: GameRules,
    surfaceSound: 'concrete' | 'metal' | 'glass',
    isPlaying: boolean
  ): { jumpRequested: boolean; eHeld: boolean; moveSpeed: number } {
    const now = performance.now();
    const w = getWeaponDef(player.activeWeapon);

    // Sync viewmodel
    this.syncViewmodel(player.activeWeapon, player.activeSkin, player.character);
    this.currentSens = this.isScoped ? settings.sensitivity * settings.scopeSensitivity : settings.sensitivity;

    // Handle discrete keys: weapon slots 1~5, Q quick-switch, R reload, F inspect
    if (isPlaying && player.alive && !this.controlsSuspended) {
      const slotKeyMap: Array<[string, WeaponSlot]> = [
        ['Digit1', 1],
        ['Digit2', 2],
        ['Digit3', 3],
        ['Digit4', 4],
        ['Digit5', 5],
      ];
      for (const [k, slot] of slotKeyMap) {
        if (this.keys.has(k)) {
          this.keys.delete(k);
          const targetW = player.slots[slot];
          if (targetW && targetW !== player.activeWeapon) {
            this.switchToWeapon(player, targetW);
          }
        }
      }

      // Classic SF2 Q-key Quick-Switch (Cancels Sniper Bolt-Action Cycle!)
      if (this.keys.has('KeyQ')) {
        this.keys.delete('KeyQ');
        const target =
          this.previousWeapon && Object.values(player.slots).includes(this.previousWeapon)
            ? this.previousWeapon
            : player.activeWeapon === player.slots[3]
            ? player.slots[1] ?? player.slots[2]
            : player.slots[3] ?? player.slots[2] ?? player.slots[1];
        if (target && target !== player.activeWeapon) {
          this.switchToWeapon(player, target);
        }
      }

      // F-key 360° Weapon Inspect!
      if (this.keys.has('KeyF')) {
        this.keys.delete('KeyF');
        if (!this.isScoped && this.reloadingUntil < now) {
          this.inspectProgress = 0;
          sfx.playUiClick();
        }
      }

      // R-key Reload
      if (this.keys.has('KeyR')) {
        this.keys.delete('KeyR');
        this.tryStartReload(player, rules, now);
      }
    }

    // Complete pending reload
    if (this.reloadingUntil > 0) {
      const remaining = this.reloadingUntil - now;
      if (!this.reloadMidPlayed && remaining < w.reloadTimeSec * 480) {
        this.reloadMidPlayed = true;
        sfx.playReload('mid');
      }
      if (now >= this.reloadingUntil) {
        this.reloadingUntil = 0;
        const mag = player.ammoInMag[player.activeWeapon] ?? 0;
        const res = player.ammoReserve[player.activeWeapon] ?? 0;
        const need = w.magSize - mag;
        const take = rules.infiniteAmmo ? need : Math.min(need, res);
        player.ammoInMag[player.activeWeapon] = mag + take;
        if (!rules.infiniteAmmo) {
          player.ammoReserve[player.activeWeapon] = Math.max(0, res - take);
        }
        sfx.playReload('end');
      }
    }

    // Right click: Scope toggle OR Heavy Melee Stab!
    let heavyMeleeTriggered = false;
    if (this.rightClickJustPressed) {
      this.rightClickJustPressed = false;
      if (isPlaying && player.alive) {
        if (w.category === 'melee') {
          heavyMeleeTriggered = true;
        } else if (w.hasScope || w.category === 'rifle') {
          this.isScoped = !this.isScoped;
          if (this.isScoped) {
            this.scopeStartTime = now;
            this.inspectProgress = -1;
          }
        }
      }
    }

    // Cancel scope while sprinting or reloading
    const wantCrouch =
      this.touchCrouch || this.keys.has('ControlLeft') || this.keys.has('ControlRight') || this.keys.has('KeyC');
    const wantSprint =
      (this.keys.has('ShiftLeft') && this.keys.has('KeyW') || this.touchMoveY > 0.82) &&
      !wantCrouch &&
      !this.isScoped;
    player.crouching = wantCrouch;
    player.sprinting = wantSprint && isPlaying && player.alive;
    player.scoped = this.isScoped;

    // Movement vector (with crisp air strafe control for bounce pad saves!)
    let fwd = 0;
    let strafe = 0;
    if (isPlaying && player.alive && !this.controlsSuspended) {
      if (this.keys.has('KeyW')) fwd += 1;
      if (this.keys.has('KeyS')) fwd -= 1;
      if (this.keys.has('KeyD')) strafe += 1;
      if (this.keys.has('KeyA')) strafe -= 1;
      if (Math.abs(this.touchMoveY) > 0.08) fwd += this.touchMoveY;
      if (Math.abs(this.touchMoveX) > 0.08) strafe += this.touchMoveX;
    }

    const len = Math.hypot(fwd, strafe);
    if (len > 1) {
      fwd /= len;
      strafe /= len;
    }

    const baseSpeed = 6.7 * w.moveSpeedFactor * rules.moveSpeedMult;
    const speedMult = player.crouching ? 0.56 : player.sprinting ? 1.38 : this.isScoped ? 0.62 : 1.0;
    const targetSpeed = baseSpeed * speedMult;

    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const wishVx = (-sinY * fwd + cosY * strafe) * targetSpeed;
    const wishVz = (-cosY * fwd - sinY * strafe) * targetSpeed;

    // Ground snappy acceleration vs mid-air WASD steering (super responsive for landing on moving bounce pads!)
    const accel = player.grounded ? 14.5 : 5.8;
    player.vx = THREE.MathUtils.lerp(player.vx, wishVx, Math.min(1, accel * dt));
    player.vz = THREE.MathUtils.lerp(player.vz, wishVz, Math.min(1, accel * dt));

    const jumpRequested =
      isPlaying && player.alive && !this.controlsSuspended && (this.keys.has('Space') || this.touchJumpQueued);
    this.touchJumpQueued = false;
    if (jumpRequested && player.grounded) {
      player.vy = 8.4 * Math.sqrt(Math.max(0.4, rules.gravityMult));
      player.grounded = false;
    }

    player.yaw = this.yaw;
    player.pitch = this.pitch;

    // Firing & Melee Trigger
    if (isPlaying && player.alive && !this.controlsSuspended && (this.mouseDownLeft || heavyMeleeTriggered)) {
      this.tryFire(player, rules, now, heavyMeleeTriggered);
      if (!w.automatic) {
        this.mouseDownLeft = false;
      }
    }

    // Recoil & Sway smooth recovery
    this.recoilKickPitch = THREE.MathUtils.lerp(this.recoilKickPitch, 0, Math.min(1, w.recoilRecovery * dt));
    this.recoilKickZ = THREE.MathUtils.lerp(this.recoilKickZ, 0, Math.min(1, 14 * dt));
    this.swayX = THREE.MathUtils.lerp(this.swayX, 0, Math.min(1, 10 * dt));
    this.swayY = THREE.MathUtils.lerp(this.swayY, 0, Math.min(1, 10 * dt));

    // Smooth eye height & dynamic FOV (Scope zoom / Sprint punch)
    const targetEye = player.crouching ? EYE_HEIGHT_CROUCH : EYE_HEIGHT_STAND;
    this.currentEyeHeight = THREE.MathUtils.lerp(this.currentEyeHeight, targetEye, Math.min(1, 14 * dt));

    const targetFov = this.isScoped
      ? w.scopeZoomFov
      : player.sprinting
      ? Math.min(110, settings.fov + 6)
      : settings.fov;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, 18 * dt));
      this.camera.updateProjectionMatrix();
    }

    // Apply Camera transform
    const horizSpeed = Math.hypot(player.vx, player.vz);
    if (player.grounded && horizSpeed > 0.6 && isPlaying && player.alive) {
      const bobFreq = player.sprinting ? 13.5 : player.crouching ? 6.5 : 9.8;
      this.bobTimer += dt * bobFreq;
      this.footstepTimer -= dt * (player.sprinting ? 1.4 : player.crouching ? 0.5 : 1.0);
      if (this.footstepTimer <= 0) {
        this.footstepTimer = 0.42;
        sfx.playFootstep(surfaceSound, player.crouching ? 0.08 : player.sprinting ? 0.25 : 0.17);
      }
    } else {
      this.footstepTimer = 0.12;
    }

    const bobY = player.grounded ? Math.sin(this.bobTimer) * 0.028 * Math.min(1, horizSpeed / 6) : 0;
    const bobX = player.grounded ? Math.cos(this.bobTimer * 0.5) * 0.022 * Math.min(1, horizSpeed / 6) : 0;

    this.camera.position.set(player.x, player.y + this.currentEyeHeight + bobY, player.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = THREE.MathUtils.clamp(this.pitch + this.recoilKickPitch, -1.5, 1.5);
    this.camera.rotation.z = -strafe * 0.015;

    // Animate First-Person Viewmodel (hide gun when inside full sniper Mil-Dot overlay!)
    const showGun = player.alive && !(this.isScoped && w.hasScope);
    this.viewmodelPivot.visible = showGun;

    if (this.builtWeapon && showGun) {
      const g = this.builtWeapon.group;
      let px = 0.24 + this.swayX + bobX * 0.4;
      let py = -0.22 + this.swayY + Math.abs(bobY) * 0.45;
      let pz = -0.46 + this.recoilKickZ;
      let rx = this.recoilKickPitch * 1.4;
      let ry = 0;
      let rz = 0;

      // SF2 Tactical Sprint pose (angled weapon tilt!)
      if (player.sprinting) {
        px -= 0.06;
        py -= 0.045;
        rx -= 0.22;
        ry += 0.52;
        rz += 0.2;
      }

      // Rifle ADS tighten
      if (this.isScoped && !w.hasScope) {
        px = THREE.MathUtils.lerp(px, 0.0, 0.85);
        py = THREE.MathUtils.lerp(py, -0.155, 0.85);
        pz += 0.08;
      }

      // Reload tilt animation
      if (this.reloadingUntil > now) {
        const p = 1 - (this.reloadingUntil - now) / (w.reloadTimeSec * 1000);
        const dip = Math.sin(p * Math.PI);
        py -= dip * 0.16;
        rx -= dip * 0.45;
        rz += dip * 0.35;
      }

      // Bolt-action pull animation on CZ700 / M200
      if (this.boltCyclingUntil > now && this.builtWeapon.boltHandle) {
        const bp = 1 - (this.boltCyclingUntil - now) / (this.boltDuration * 1000);
        const pull = Math.sin(bp * Math.PI);
        this.builtWeapon.boltHandle.position.z = 0.04 + pull * 0.08;
        this.builtWeapon.boltHandle.rotation.z = pull * 0.8;
        rz += pull * 0.16;
      } else if (this.builtWeapon.boltHandle) {
        this.builtWeapon.boltHandle.position.z = 0.04;
        this.builtWeapon.boltHandle.rotation.z = 0;
      }

      // Melee slash animation
      if (this.meleeSwingTimer > 0) {
        this.meleeSwingTimer = Math.max(0, this.meleeSwingTimer - dt * 4.5);
        const swing = Math.sin(this.meleeSwingTimer * Math.PI);
        px -= swing * 0.22;
        pz -= swing * 0.18;
        rx -= swing * 0.9;
        ry += swing * 0.7;
      }

      // F-Key 360° Weapon Inspect Showcase Animation!
      if (this.inspectProgress >= 0) {
        this.inspectProgress += dt * 0.42;
        if (this.inspectProgress >= 1) {
          this.inspectProgress = -1;
        } else {
          const p = this.inspectProgress;
          const ease = Math.sin(p * Math.PI);
          px = THREE.MathUtils.lerp(px, 0.02, ease);
          py = THREE.MathUtils.lerp(py, -0.14, ease);
          pz = THREE.MathUtils.lerp(pz, -0.38, ease);
          ry += p * Math.PI * 2; // full 360 showcase rotation!
          rx += Math.sin(p * Math.PI * 2) * 0.28;
          rz += ease * 0.22;
        }
      }

      g.position.set(px, py, pz);
      g.rotation.set(rx, ry, rz);
    }

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) this.muzzleFlashMesh.visible = false;
    }

    return {
      jumpRequested,
      eHeld: this.keys.has('KeyE'),
      moveSpeed: horizSpeed,
    };
  }

  public switchToWeapon(player: PlayerState, nextWeapon: WeaponId): void {
    this.previousWeapon = player.activeWeapon;
    player.activeWeapon = nextWeapon;
    player.activeSkin = player.loadout.weaponSkins[nextWeapon] ?? player.loadout.defaultSkin;
    // Classic SF2 Q-Switch immediately cancels bolt cycling & reload!
    this.boltCyclingUntil = 0;
    this.reloadingUntil = 0;
    this.isScoped = false;
    this.inspectProgress = -1;
    this.nextFireAt = Math.min(this.nextFireAt, performance.now() + 140);
    sfx.playUiClick();
    this.onSwitchWeapon?.(nextWeapon);
  }

  private tryStartReload(player: PlayerState, rules: GameRules, now: number): void {
    const w = getWeaponDef(player.activeWeapon);
    if (w.reloadTimeSec <= 0 || this.reloadingUntil > now) return;
    const mag = player.ammoInMag[player.activeWeapon] ?? 0;
    const res = player.ammoReserve[player.activeWeapon] ?? 0;
    if (mag >= w.magSize || (!rules.infiniteAmmo && res <= 0)) return;
    this.isScoped = false;
    this.inspectProgress = -1;
    this.reloadingUntil = now + w.reloadTimeSec * 1000;
    this.reloadMidPlayed = false;
    sfx.playReload('start');
  }

  private tryFire(player: PlayerState, rules: GameRules, now: number, heavyMelee: boolean): void {
    const w = getWeaponDef(player.activeWeapon);
    if (now < this.nextFireAt || now < this.reloadingUntil || now < this.boltCyclingUntil) return;

    // Cancel inspect on fire
    this.inspectProgress = -1;

    if (w.category === 'melee') {
      const cd = heavyMelee && w.meleeHeavyCooldownSec ? w.meleeHeavyCooldownSec * 1000 : (60 / w.rpm) * 1000;
      this.nextFireAt = now + cd;
      this.meleeSwingTimer = 1.0;
      const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
      this.onFire?.({
        origin: this.camera.position.clone(),
        dir,
        weaponId: player.activeWeapon,
        skinId: player.activeSkin,
        spreadRad: 0,
        heavyMelee,
      });
      return;
    }

    const mag = player.ammoInMag[player.activeWeapon] ?? 0;
    if (mag <= 0) {
      if (w.category !== 'grenade') this.tryStartReload(player, rules, now);
      return;
    }

    // Consume ammo
    if (!(rules.infiniteAmmo || (w.category === 'grenade' && rules.infiniteGrenades))) {
      player.ammoInMag[player.activeWeapon] = mag - 1;
    }

    // Fire cooldown & bolt cycle
    this.nextFireAt = now + (60 / w.rpm) * 1000;
    if (w.boltActionTimeSec > 0) {
      this.boltCyclingUntil = now + w.boltActionTimeSec * 1000;
      this.boltDuration = w.boltActionTimeSec;
      this.isScoped = false; // Unscope on sniper shot (SF2 quick-scope rhythm!)
    }

    // Calculate accuracy spread (Sniper quick-scope converges in 105-118ms!)
    const horizSpeed = Math.hypot(player.vx, player.vz);
    let spread = w.spreadBase;
    if (!player.grounded) spread = w.spreadAir;
    else if (horizSpeed > 1.5) spread = w.spreadMove;
    if (this.isScoped) {
      const qsRatio = this.getQuickScopeAccuracyRatio(player.activeWeapon, now);
      spread = THREE.MathUtils.lerp(spread, w.spreadScoped, qsRatio);
    }

    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    this.onFire?.({
      origin: this.camera.position.clone(),
      dir,
      weaponId: player.activeWeapon,
      skinId: player.activeSkin,
      spreadRad: spread,
    });

    // Apply snappy recoil kick!
    this.recoilKickPitch += w.recoilPitch;
    this.recoilKickZ = Math.min(0.11, this.recoilKickZ + 0.045);
    this.yaw += (Math.random() - 0.5) * w.recoilYaw * 2;

    // Auto-reload on empty magazine
    if ((player.ammoInMag[player.activeWeapon] ?? 0) <= 0 && w.reloadTimeSec > 0) {
      setTimeout(() => {
        if (player.alive && player.activeWeapon === w.id) {
          this.tryStartReload(player, rules, performance.now());
        }
      }, 220);
    }
  }
}
