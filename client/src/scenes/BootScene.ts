import Phaser from 'phaser';
import { CAT_VARIANT_COUNT } from '../../../shared/protocol.js';
import { registerPixelSprites } from '../art/pixelSprites.js';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  public preload(): void {
    this.load.image('table_bg', './assets/table_bg.webp');
    this.load.image('prop_lamp_on', './assets/prop_lamp_on.webp');
    this.load.image('prop_lamp_off', './assets/prop_lamp_off.webp');
    this.load.image('lamp_pull_chain', './assets/lamp_pull_chain.webp');
    this.load.image('prop_mug_0', './assets/prop_mug_0.webp');
    this.load.image('prop_mug_1', './assets/prop_mug_1.webp');
    this.load.image('prop_mug_2', './assets/prop_mug_2.webp');
    this.load.image('prop_mug_3', './assets/prop_mug_3.webp');
    this.load.image('prop_carafe', './assets/prop_carafe.webp');
    this.load.image('prop_mate_0', './assets/prop_mate_0.webp');
    this.load.image('prop_mate_1', './assets/prop_mate_1.webp');
    this.load.image('prop_mate_2', './assets/prop_mate_2.webp');
    this.load.image('prop_mate_3', './assets/prop_mate_3.webp');
    this.load.image('prop_mate_damp', './assets/prop_mate_damp.webp');
    this.load.image('prop_mate_washed', './assets/prop_mate_washed.webp');
    this.load.image('prop_termo', './assets/prop_termo.webp');
    this.load.image('prop_yerba', './assets/prop_yerba.webp');
    this.load.image('prop_bell', './assets/prop_bell.webp');
    this.load.image('prop_radio_off', './assets/prop_radio_off.webp');
    this.load.image('prop_radio_on', './assets/prop_radio_on.webp');
    this.load.image('prop_radio_closeup_off', './assets/prop_radio_closeup_off.webp');
    this.load.image('prop_radio_closeup_on', './assets/prop_radio_closeup_on.webp');
    this.load.spritesheet('guess_who_portraits', './assets/guess_who_portraits.webp', {
      frameWidth: 256,
      frameHeight: 256
    });
    this.load.image('arm_male', './assets/arm_male.webp');
    this.load.image('arm_male_palm', './assets/arm_male_palm.webp');
    this.load.image('arm_male_grip', './assets/arm_male_grip.webp');
    this.load.image('arm_male_grip_cap', './assets/arm_male_grip_cap.webp');
    this.load.image('arm_male_clap', './assets/arm_male_clap.webp');
    this.load.image('arm_male_clap_open', './assets/arm_male_clap_open.webp');
    this.load.image('arm_male_clap_rebound', './assets/arm_male_clap_rebound.webp');
    this.load.image('arm_male_clap_base', './assets/arm_male_clap_base.webp');
    this.load.image('arm_male_clap_base_open', './assets/arm_male_clap_base_open.webp');
    this.load.image('arm_male_clap_base_rebound', './assets/arm_male_clap_base_rebound.webp');
    this.load.image('arm_male_highfive', './assets/arm_male_highfive.webp');
    this.load.image('arm_male_thumbsup', './assets/arm_male_thumbsup.webp');
    this.load.image('arm_male_write', './assets/arm_male_write.webp');
    this.load.image('arm_male_wiggle_a', './assets/arm_male_wiggle_a.webp');
    this.load.image('arm_male_wiggle_b', './assets/arm_male_wiggle_b.webp');
    this.load.image('arm_female_plain', './assets/arm_female_plain.webp');
    this.load.image('arm_female_plain_palm', './assets/arm_female_plain_palm.webp');
    this.load.image('arm_female_plain_grip', './assets/arm_female_plain_grip.webp');
    this.load.image('arm_female_grip_cap', './assets/arm_female_grip_cap.webp');
    this.load.image('arm_female_plain_clap', './assets/arm_female_plain_clap.webp');
    this.load.image('arm_female_plain_clap_open', './assets/arm_female_plain_clap_open.webp');
    this.load.image('arm_female_plain_clap_rebound', './assets/arm_female_plain_clap_rebound.webp');
    this.load.image('arm_female_plain_clap_base', './assets/arm_female_plain_clap_base.webp');
    this.load.image('arm_female_plain_clap_base_open', './assets/arm_female_plain_clap_base_open.webp');
    this.load.image('arm_female_plain_clap_base_rebound', './assets/arm_female_plain_clap_base_rebound.webp');
    this.load.image('arm_female_plain_highfive', './assets/arm_female_plain_highfive.webp');
    this.load.image('arm_female_plain_thumbsup', './assets/arm_female_plain_thumbsup.webp');
    this.load.image('arm_female_plain_write', './assets/arm_female_plain_write.webp');
    this.load.image('arm_female_plain_wiggle_a', './assets/arm_female_plain_wiggle_a.webp');
    this.load.image('arm_female_plain_wiggle_b', './assets/arm_female_plain_wiggle_b.webp');
    this.load.image('arm_female_bracelet', './assets/arm_female_bracelet.webp');
    this.load.image('arm_female_bracelet_palm', './assets/arm_female_bracelet_palm.webp');
    this.load.image('arm_female_bracelet_grip', './assets/arm_female_bracelet_grip.webp');
    this.load.image('arm_female_bracelet_clap', './assets/arm_female_bracelet_clap.webp');
    this.load.image('arm_female_bracelet_clap_open', './assets/arm_female_bracelet_clap_open.webp');
    this.load.image('arm_female_bracelet_clap_rebound', './assets/arm_female_bracelet_clap_rebound.webp');
    this.load.image('arm_female_bracelet_clap_base', './assets/arm_female_bracelet_clap_base.webp');
    this.load.image('arm_female_bracelet_clap_base_open', './assets/arm_female_bracelet_clap_base_open.webp');
    this.load.image('arm_female_bracelet_clap_base_rebound', './assets/arm_female_bracelet_clap_base_rebound.webp');
    this.load.image('arm_female_bracelet_highfive', './assets/arm_female_bracelet_highfive.webp');
    this.load.image('arm_female_bracelet_wiggle_a', './assets/arm_female_bracelet_wiggle_a.webp');
    this.load.image('arm_female_bracelet_wiggle_b', './assets/arm_female_bracelet_wiggle_b.webp');

    for (let i = 0; i < CAT_VARIANT_COUNT; i++) {
      this.load.image(`cat_${i}`, `./assets/cat_${i}.webp`);
    }
  }

  public create(): void {
    registerPixelSprites(this);
    this.scene.start('TableScene');
  }
}
