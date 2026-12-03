import Phaser from 'phaser';
import {
  CAT_VARIANT_COUNT,
  type FxEventKey,
  type GestureType,
  type GuessWhoPrivateState,
  type PaddleChoice,
  type PropType,
  type SeatRole,
  type TableState
} from '../../../shared/protocol.js';
import { PALETTE } from '../art/pixelSprites.js';
import type { RetroAudio } from '../audio/retroAudio.js';
import type { GameClient } from '../net/gameClient.js';
import { GuessWhoBoard } from './GuessWhoBoard.js';
import { AcRig } from './rigs/AcRig.js';
import { ArmPaddleRig } from './rigs/ArmPaddleRig.js';
import { CatPlushieManager } from './rigs/CatPlushieManager.js';
import { DrinkRigController } from './rigs/DrinkRigController.js';
import { GestureChoreographer } from './rigs/GestureChoreographer.js';
import { LampBellRig } from './rigs/LampBellRig.js';
import { getTableNoteInkLayout } from './rigs/noteInkLayout.js';
import { PaperRig } from './rigs/PaperRig.js';
import { RadioRig } from './rigs/RadioRig.js';
import { TableCueHelper } from './rigs/TableCueHelper.js';

export interface SceneBridge {
  client: GameClient;
  audio: RetroAudio;
  onSceneReady?: (scene: TableScene) => void;
  onOpenNote: () => void;
  onNotice: (text: string) => void;
}

declare global {
  interface Window {
    __TEST__?: {
      ready: boolean;
      seat: () => SeatRole | null;
      state: () => TableState | null;
      arms: () => {
        localLeft: { x: number; y: number; angle: number; scaleX: number; scaleY: number; texture: string };
        localRight: { x: number; y: number; angle: number; scaleX: number; scaleY: number; texture: string };
        oppLeft: { x: number; y: number; angle: number; scaleX: number; scaleY: number; texture: string; visible: boolean };
        oppRight: { x: number; y: number; angle: number; scaleX: number; scaleY: number; texture: string; visible: boolean };
      };
      cats: () => Record<
        SeatRole,
        { variant: number | null; x: number; y: number; midAir: boolean; texture: string } | null
      >;
      paddles: () => {
        localYes: { visible: boolean; x: number; y: number; alpha: number; texture: string };
        localNo: { visible: boolean; x: number; y: number; alpha: number; texture: string };
        oppYes: { visible: boolean; x: number; y: number; alpha: number; texture: string };
        oppNo: { visible: boolean; x: number; y: number; alpha: number; texture: string };
      };
      bell: () => { scaleX: number; scaleY: number };
      ambientLight: () => {
        alpha: number;
        on: boolean;
        lampOn: boolean;
        nightGlowVisible: boolean;
        lampPatchAlpha: number;
        leftCoolAlpha: number;
      };
      radio: () => {
        batteries: boolean;
        on: boolean;
        dialGlowVisible: boolean;
        batteriesSpriteVisible: boolean;
        stationIndex: number;
        needleX: number;
        volume: number;
        antennaPose: number;
        antennaAngle: number;
      };
      drinkCard: () => {
        visible: boolean;
        x: number;
        y: number;
        angle: number;
        scaleX: number;
        scaleY: number;
        depth: number;
        texture: string;
      };
      drinkRig: () => {
        local: {
          switching: boolean;
          drinkStyle: string | null;
          mug: { visible: boolean; x: number; y: number; angle: number };
          mate: { visible: boolean; x: number; y: number; angle: number };
          termo: { visible: boolean; x: number; y: number; angle: number };
          yerba: { visible: boolean; x: number; y: number; angle: number };
          steamVisible: boolean;
        };
        opp: {
          switching: boolean;
          drinkStyle: string | null;
          mug: { visible: boolean; x: number; y: number; angle: number };
          mate: { visible: boolean; x: number; y: number; angle: number };
          termo: { visible: boolean; x: number; y: number; angle: number };
          yerba: { visible: boolean; x: number; y: number; angle: number };
          steamVisible: boolean;
        };
      };
      ac: () => {
        acOn: boolean;
        acTemp: number;
        acMode: string;
        holder: SeatRole | null;
        tableVisible: boolean;
        tableX: number;
        tableY: number;
        closeupVisible: boolean;
        closeupX: number;
        closeupY: number;
        silhouetteVisible: boolean;
        breezeVisible: boolean;
        breezeTint: number | null;
        lcdText: string;
        lcdModeText: string;
      };
    };
  }
}

export class TableScene extends Phaser.Scene {
  private bridge!: SceneBridge;
  private latestState: TableState | null = null;
  private localSeat: SeatRole | null = null;
  private guessWhoPrivateState: GuessWhoPrivateState | null = null;
  private guessWhoBoard: GuessWhoBoard | null = null;

  private cues!: TableCueHelper;
  private lampBellRig!: LampBellRig;
  private radioRig!: RadioRig;
  private acRig!: AcRig;
  private drinkController!: DrinkRigController;
  private armPaddleRig!: ArmPaddleRig;
  private gestureChoreographer!: GestureChoreographer;
  private paperRig!: PaperRig;
  private catManager!: CatPlushieManager;

  private oppPlaqueText!: Phaser.GameObjects.Text;
  private localPlaqueText!: Phaser.GameObjects.Text;

  private writeOscPhase = 0;
  private lastTickAt = 0;
  private prevPhase: string | null = null;
  private prevLocalPaddle: PaddleChoice | null = null;
  private prevOppPaddle: PaddleChoice | null = null;
  private prevRevealedText: string | null = null;

  constructor() {
    super('TableScene');
  }

  public create(): void {
    this.bridge = this.registry.get('bridge') as SceneBridge;
    this.add.image(960, 540, 'table_bg').setDisplaySize(1920, 1080).setDepth(0);

    this.cues = new TableCueHelper(this);
    this.lampBellRig = new LampBellRig(this, this.bridge.client, this.bridge.audio, this.cues);
    this.radioRig = new RadioRig(this, this.bridge.client, this.bridge.audio, this.cues);
    this.acRig = new AcRig(this, this.bridge.client, this.bridge.audio, this.cues);
    this.drinkController = new DrinkRigController(
      this,
      this.bridge.client,
      this.bridge.audio,
      this.cues,
      this.bridge.onNotice
    );
    this.armPaddleRig = new ArmPaddleRig(
      this,
      this.bridge.client,
      this.bridge.audio,
      () => ({ state: this.latestState, seat: this.resolveLocalSeat() }),
      this.bridge.onNotice
    );
    this.gestureChoreographer = new GestureChoreographer(this, this.armPaddleRig, this.bridge.audio, this.cues);
    this.paperRig = new PaperRig(
      this,
      this.bridge.audio,
      () => ({ state: this.latestState, seat: this.localSeat ?? this.bridge.client.getSeat() }),
      this.bridge.onOpenNote,
      this.cues
    );
    this.catManager = new CatPlushieManager(this, this.bridge.client, this.bridge.audio, this.cues);
    this.guessWhoBoard = new GuessWhoBoard(this);
    this.createTablePlaques();

    this.exposeTestHook();
    this.bridge.onSceneReady?.(this);

    const currentSeat = this.bridge.client.getSeat();
    const currentState = this.bridge.client.getState();
    if (currentSeat) {
      this.localSeat = currentSeat;
    }
    if (currentState) {
      this.applyState(currentState);
    }

    this.events.on('shutdown', () => {
      this.guessWhoBoard?.hide();
      this.acRig.clear();
      this.drinkController.clear();
      this.gestureChoreographer.clear();
      this.catManager.clearAll();
      this.cues.clear();
      this.tweens.killAll();
    });
  }

  public setLocalSeat(seat: SeatRole): void {
    this.localSeat = seat;
    if (this.latestState) {
      this.applyState(this.latestState);
    }
  }

  public setNoteOverlayOpen(open: boolean): void {
    this.paperRig?.setOverlayOpen(open);
    if (this.latestState && this.sys.isActive()) {
      this.paperRig.update(this.latestState, this.resolveLocalSeat(), this.latestState.phase, this.prevRevealedText);
    }
  }

  public setGuessWhoPrivateState(state: GuessWhoPrivateState | null): void {
    this.guessWhoPrivateState = state;
    if (this.latestState) {
      this.updateGuessWhoBoards(this.latestState, this.resolveLocalSeat());
    }
  }

  public applyState(state: TableState): void {
    this.latestState = state;
    if (!this.sys.isActive()) {
      return;
    }

    const mySeat = this.resolveLocalSeat();
    const oppSeat: SeatRole = mySeat === 'host' ? 'guest' : 'host';
    const me = state.players[mySeat];
    const opp = state.players[oppSeat];

    this.localPlaqueText.setText(me.nickname || 'Vos');
    this.oppPlaqueText.setText(opp.connected && opp.nickname ? opp.nickname : 'Asiento vacío');

    this.lampBellRig.updateLightingVisual(state.lampOn, state.ambientLightOn);
    this.radioRig.sync(state, mySeat, this.bridge.client.getServerNow());
    this.acRig.sync(state, mySeat);
    this.drinkController.updateDrinks(me, opp);

    const vis = this.armPaddleRig.getLocalAndOppVisibility();
    this.armPaddleRig.updateSeatPresence(
      me.armStyle,
      vis.local.effectiveChoice,
      opp.connected,
      opp.armStyle,
      vis.opp.effectiveChoice,
      this.gestureChoreographer.hasActiveSeatGesture(true),
      this.gestureChoreographer.hasActiveSeatGesture(false)
    );
    this.armPaddleRig.updatePaddlePositions(
      me.paddle,
      opp.paddle,
      opp.connected,
      state.phase,
      mySeat,
      this.prevLocalPaddle,
      this.prevOppPaddle,
      this.prevPhase,
      (isLocal) => this.gestureChoreographer.hasActiveSeatGesture(isLocal),
      (isLocal) => this.gestureChoreographer.clearSeatGesture(isLocal)
    );
    this.paperRig.update(state, mySeat, this.prevPhase, this.prevRevealedText);
    this.catManager.syncPersistentCats(state, mySeat);
    this.updateGuessWhoBoards(state, mySeat);

    this.prevPhase = state.phase;
    this.prevLocalPaddle = me.paddle;
    this.prevOppPaddle = opp.paddle;
    this.prevRevealedText = state.paper.revealedText;
  }

  public handleFx(
    actorSeat: SeatRole,
    kind: 'prop' | 'gesture' | 'cat',
    key: FxEventKey,
    variant?: number,
    targetSeat?: SeatRole
  ): void {
    const mySeat = this.resolveLocalSeat();
    const isLocal = actorSeat === mySeat;

    if (kind === 'cat') {
      this.handleCatFx(actorSeat, isLocal, key, variant, targetSeat);
      return;
    }

    if (kind === 'prop') {
      this.handlePropFx(mySeat, isLocal, key, variant);
      return;
    }

    if (key === 'high_five_hit') {
      this.gestureChoreographer.handleMutualHighFiveFx();
      return;
    }

    if (key === 'heart_release') {
      this.gestureChoreographer.handleHeartReleaseFx(isLocal);
      return;
    }

    this.gestureChoreographer.handleGestureFx(isLocal, key as GestureType);
  }

  private handleCatFx(
    actorSeat: SeatRole,
    isLocal: boolean,
    key: FxEventKey,
    variant?: number,
    targetSeat?: SeatRole
  ): void {
    const oppOfActor: SeatRole = actorSeat === 'host' ? 'guest' : 'host';
    const resolvedTarget: SeatRole = targetSeat ?? oppOfActor;
    if (key === 'pet_cat') {
      this.catManager.animateCatPet(resolvedTarget);
      return;
    }
    const catId = typeof variant === 'number' && variant >= 0 && variant < CAT_VARIANT_COUNT ? variant : 0;
    this.catManager.animateCatThrow(isLocal, catId, resolvedTarget, () => this.latestState);
  }

  private handlePropFx(mySeat: SeatRole, isLocal: boolean, key: FxEventKey, variant?: number): void {
    const simplePropHandlers: Partial<Record<FxEventKey, () => void>> = {
      bell: () => this.lampBellRig.animateBell(),
      lamp: () => this.lampBellRig.animateLampPull(),
      remote: () => this.lampBellRig.animateRemotePress(),
      radio_batteries: () => this.radioRig.animateBatteriesInsert(),
      radio_antenna: () => this.radioRig.animateRadioAntenna(),
      radio_volume: () => this.radioRig.animateRadioVolume(variant ?? this.latestState?.radioVolume ?? 70),
      radio: () =>
        this.radioRig.animateRadioToggle(
          Boolean(this.latestState?.radioOn),
          this.latestState?.radioStation ?? 0,
          this.latestState?.radioAnchorAt ?? null,
          this.latestState?.radioTuningMs ?? 0,
          this.bridge.client.getServerNow()
        ),
      radio_tune: () =>
        this.radioRig.animateRadioTune(
          this.latestState?.radioStation ?? 0,
          this.latestState?.radioAnchorAt ?? null,
          this.latestState?.radioTuningMs ?? 0,
          this.bridge.client.getServerNow()
        )
    };

    const simpleHandler = simplePropHandlers[key];
    if (simpleHandler) {
      simpleHandler();
      return;
    }

    if (key === 'ac_grab' || key === 'ac_release' || key === 'ac_power' || key === 'ac_temp' || key === 'ac_mode') {
      this.acRig.handlePropFx(key, variant, isLocal);
      return;
    }

    const oppSeat: SeatRole = mySeat === 'host' ? 'guest' : 'host';
    const playerSeat = isLocal ? mySeat : oppSeat;
    this.drinkController.handlePropFx(isLocal, key as PropType, variant, playerSeat, this.latestState);
  }

  public update(time: number, delta: number): void {
    const state = this.latestState;
    if (!state) {
      return;
    }

    this.lampBellRig.updateFlicker(time, state.lampOn, state.ambientLightOn);
    this.radioRig.update(time);
    this.acRig.updateBreeze(time);
    this.drinkController.updateSteam(time);
    this.updateWritingArmPose(state, time, delta);
    this.armPaddleRig.syncArmGripLayers();
  }

  private resolveLocalSeat(): SeatRole {
    return this.localSeat ?? this.bridge.client.getSeat() ?? 'host';
  }

  private updateGuessWhoBoards(state: TableState, localSeat: SeatRole): void {
    const secret =
      this.guessWhoPrivateState?.secretCharacterId ?? state.guessWho.revealedCharacters?.[localSeat] ?? null;
    this.guessWhoBoard?.update(state, localSeat, secret);
  }

  private resolveActiveWriter(state: TableState): {
    isWriterLocal: boolean;
    writerSeat: SeatRole;
    activeMode: TableState['players']['host']['noteCompose'];
  } | null {
    if (state.phase !== 'writing_note') {
      return null;
    }
    const mySeat = this.resolveLocalSeat();
    const oppSeat: SeatRole = mySeat === 'host' ? 'guest' : 'host';
    const localCompose = state.players[mySeat].noteCompose;
    const oppCompose = state.players[oppSeat].connected ? state.players[oppSeat].noteCompose : 'idle';

    if (localCompose !== 'idle') {
      this.gestureChoreographer.clearSeatGesture(true);
      return { isWriterLocal: true, writerSeat: mySeat, activeMode: localCompose };
    }
    if (oppCompose !== 'idle') {
      this.gestureChoreographer.clearSeatGesture(false);
      return { isWriterLocal: false, writerSeat: oppSeat, activeMode: oppCompose };
    }
    return null;
  }

  private updateWritingArmPose(state: TableState, time: number, delta: number): void {
    const activeWriter = this.resolveActiveWriter(state);
    if (!activeWriter) {
      return;
    }

    const { isWriterLocal, writerSeat, activeMode } = activeWriter;
    const writerProfile = state.players[writerSeat];
    const writerStyle = writerProfile.armStyle;
    if (!writerStyle) {
      return;
    }

    const targetArm = isWriterLocal ? this.armPaddleRig.localRightArm : this.armPaddleRig.oppRightArm;
    this.tweens.killTweensOf(targetArm);
    targetArm.setTexture(this.armPaddleRig.armKey(writerStyle, false, 'write')).setDepth(26).setScale(0.85);

    const inkLayout = getTableNoteInkLayout(writerProfile.noteDraftLength, !isWriterLocal);
    const paperCenterY = isWriterLocal ? 648 : 432;
    const baseTipX = 960 + inkLayout.tipOffsetX;
    const baseTipY = paperCenterY + inkLayout.tipOffsetY;
    const baseAngle = isWriterLocal ? -4 : 4;
    let tipX = baseTipX;
    let tipY = baseTipY;
    let angleDeg = baseAngle;

    if (activeMode === 'typing') {
      this.writeOscPhase += delta * 0.015;
      tipX = baseTipX + Math.sin(this.writeOscPhase * 2.1) * 6;
      tipY = baseTipY + Math.sin(this.writeOscPhase * 3.2) * 4;
      angleDeg = baseAngle + Math.cos(this.writeOscPhase * 1.4) * 3.5;

      if (!isWriterLocal && time - this.lastTickAt > 340) {
        this.lastTickAt = time;
        this.bridge.audio.playPencilTick();
      }
    }

    const scale = 0.85;
    const isMale = writerStyle === 'male';
    const dxRaw = (isMale ? 90 - 249.5 : 67 - 201.5) * scale;
    const dyRaw = (isMale ? 14.5 - 767 : 14 - 730) * scale * (isWriterLocal ? 1 : -1);
    const rad = (angleDeg * Math.PI) / 180;
    const rx = dxRaw * Math.cos(rad) - dyRaw * Math.sin(rad);
    const ry = dxRaw * Math.sin(rad) + dyRaw * Math.cos(rad);
    targetArm.setPosition(tipX - rx, tipY - ry).setAngle(angleDeg);
  }

  private createPlaque(x: number, y: number, initialText: string): Phaser.GameObjects.Text {
    const w = 324;
    const h = 60;
    this.add.rectangle(x + 4, y + 5, w, h, 0x0d0906, 0.88).setDepth(11);
    const bg = this.add.rectangle(x, y, w, h, 0x241b12, 0.98).setDepth(12);
    bg.setStrokeStyle(3, 0xb58a3f);
    this.add.rectangle(x, y, w - 8, h - 8, 0x1e160e, 0.55).setStrokeStyle(1, 0x7d5622).setDepth(12);
    const rx = w / 2 - 8;
    const ry = h / 2 - 8;
    const corners: ReadonlyArray<readonly [number, number]> = [
      [-rx, -ry],
      [rx, -ry],
      [-rx, ry],
      [rx, ry]
    ];
    for (const [ox, oy] of corners) {
      this.add.rectangle(x + ox, y + oy, 4, 4, 0xffd257).setDepth(13);
    }
    return this.add
      .text(x, y, initialText, {
        fontFamily: '"Silkscreen", monospace',
        fontStyle: 'bold',
        fontSize: '26px',
        color: PALETTE.amberCore,
        shadow: { offsetX: 2, offsetY: 2, color: PALETTE.voidBg, fill: true }
      })
      .setOrigin(0.5)
      .setDepth(13);
  }

  private createTablePlaques(): void {
    this.oppPlaqueText = this.createPlaque(180, 146, 'Asiento vacío');
    this.localPlaqueText = this.createPlaque(180, 914, 'Vos');
    void document.fonts?.ready.then(() => {
      if (!this.scene.isActive()) {
        return;
      }
      this.oppPlaqueText.setFontFamily('"Silkscreen", monospace');
      this.localPlaqueText.setFontFamily('"Silkscreen", monospace');
    });
  }

  private exposeTestHook(): void {
    const readArm = (arm: Phaser.GameObjects.Image) => ({
      x: arm.x,
      y: arm.y,
      angle: arm.angle,
      scaleX: arm.scaleX,
      scaleY: arm.scaleY,
      texture: arm.texture.key
    });
    const readPaddle = (p: Phaser.GameObjects.Image) => ({
      visible: p.visible,
      x: p.x,
      y: p.y,
      alpha: p.alpha,
      texture: p.texture.key
    });
    window.__TEST__ = {
      ready: true,
      seat: () => this.localSeat ?? this.bridge.client.getSeat(),
      state: () => this.latestState ?? this.bridge.client.getState(),
      arms: () => ({
        localLeft: readArm(this.armPaddleRig.localLeftArm),
        localRight: readArm(this.armPaddleRig.localRightArm),
        oppLeft: { ...readArm(this.armPaddleRig.oppLeftArm), visible: this.armPaddleRig.oppLeftArm.visible },
        oppRight: { ...readArm(this.armPaddleRig.oppRightArm), visible: this.armPaddleRig.oppRightArm.visible }
      }),
      cats: () => ({
        host: this.catManager.getSnapshot('host'),
        guest: this.catManager.getSnapshot('guest')
      }),
      paddles: () => ({
        localYes: readPaddle(this.armPaddleRig.localYes),
        localNo: readPaddle(this.armPaddleRig.localNo),
        oppYes: readPaddle(this.armPaddleRig.oppYes),
        oppNo: readPaddle(this.armPaddleRig.oppNo)
      }),
      bell: () => this.lampBellRig.getBellScale(),
      ambientLight: () => this.lampBellRig.getAmbientLightingState(),
      radio: () => this.radioRig.getSnapshot(),
      drinkCard: () => this.drinkController.getSwitchCardSnapshot(),
      drinkRig: () => this.drinkController.getDrinkSnapshot(),
      ac: () => this.acRig.getSnapshot()
    };
  }
}
