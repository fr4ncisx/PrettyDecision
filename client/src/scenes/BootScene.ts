import Phaser from 'phaser';
import { CAT_VARIANT_COUNT } from '../../../shared/protocol.js';
import { registerPixelSprites } from '../art/pixelSprites.js';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  public preload(): void {
    this.load.image('table_bg', './assets/table_bg.png');
    this.load.image('prop_lamp_on', './assets/prop_lamp_on.png');
    this.load.image('prop_lamp_off', './assets/prop_lamp_off.png');
    this.load.image('lamp_pull_chain', './assets/lamp_pull_chain.png');
    this.load.image('prop_mug_0', './assets/prop_mug_0.png');
    this.load.image('prop_mug_1', './assets/prop_mug_1.png');
    this.load.image('prop_mug_2', './assets/prop_mug_2.png');
    this.load.image('prop_mug_3', './assets/prop_mug_3.png');
    this.load.image('prop_carafe', './assets/prop_carafe.png');
    this.load.image('prop_mate_0', './assets/prop_mate_0.png');
    this.load.image('prop_mate_1', './assets/prop_mate_1.png');
    this.load.image('prop_mate_2', './assets/prop_mate_2.png');
    this.load.image('prop_mate_3', './assets/prop_mate_3.png');
    this.load.image('prop_mate_washed', './assets/prop_mate_washed.png');
    this.load.image('prop_termo', './assets/prop_termo.png');
    this.load.image('prop_yerba', './assets/prop_yerba.png');
    this.load.image('prop_bell', './assets/prop_bell.png');
    this.load.image('arm_male', './assets/arm_male.png');
    this.load.image('arm_male_palm', './assets/arm_male_palm.png');
    this.load.image('arm_male_grip', './assets/arm_male_grip.png');
    this.load.image('arm_male_grip_cap', './assets/arm_male_grip_cap.png');
    this.load.image('arm_male_clap', './assets/arm_male_clap.png');
    this.load.image('arm_male_highfive', './assets/arm_male_highfive.png');
    this.load.image('arm_male_write', './assets/arm_male_write.png');
    this.load.image('arm_male_wiggle_a', './assets/arm_male_wiggle_a.png');
    this.load.image('arm_male_wiggle_b', './assets/arm_male_wiggle_b.png');
    this.load.image('arm_female_plain', './assets/arm_female_plain.png');
    this.load.image('arm_female_plain_palm', './assets/arm_female_plain_palm.png');
    this.load.image('arm_female_plain_grip', './assets/arm_female_plain_grip.png');
    this.load.image('arm_female_grip_cap', './assets/arm_female_grip_cap.png');
    this.load.image('arm_female_plain_clap', './assets/arm_female_plain_clap.png');
    this.load.image('arm_female_plain_highfive', './assets/arm_female_plain_highfive.png');
    this.load.image('arm_female_plain_write', './assets/arm_female_plain_write.png');
    this.load.image('arm_female_plain_wiggle_a', './assets/arm_female_plain_wiggle_a.png');
    this.load.image('arm_female_plain_wiggle_b', './assets/arm_female_plain_wiggle_b.png');
    this.load.image('arm_female_bracelet', './assets/arm_female_bracelet.png');
    this.load.image('arm_female_bracelet_palm', './assets/arm_female_bracelet_palm.png');
    this.load.image('arm_female_bracelet_grip', './assets/arm_female_bracelet_grip.png');
    this.load.image('arm_female_bracelet_clap', './assets/arm_female_bracelet_clap.png');
    this.load.image('arm_female_bracelet_highfive', './assets/arm_female_bracelet_highfive.png');
    this.load.image('arm_female_bracelet_wiggle_a', './assets/arm_female_bracelet_wiggle_a.png');
    this.load.image('arm_female_bracelet_wiggle_b', './assets/arm_female_bracelet_wiggle_b.png');

    for (let i = 0; i < CAT_VARIANT_COUNT; i++) {
      this.load.image(`cat_${i}`, `./assets/cat_${i}.png`);
    }
  }

  public create(): void {
    registerPixelSprites(this);
    this.scene.start('TableScene');
  }
}
