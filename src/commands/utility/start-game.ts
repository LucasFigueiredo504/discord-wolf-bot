import {
  SlashCommandBuilder,
  ButtonBuilder,
  EmbedBuilder,
  ButtonStyle,
  ActionRowBuilder,
  ChatInputCommandInteraction,
  MessageFlags,
} from "discord.js";
import { setTimeout } from "node:timers/promises";
import gameManager from "../../game-state";
import {
  createGameContext,
  handleNewRound,
  createBotPlayers,
} from "../../game-handlers";
import { GameContext, GameState } from "../../types";

const MESSAGES = {
  GAME_EXISTS: "Já existe um jogo em andamento neste canal!",
  NOT_ENOUGH_PLAYERS:
    "Não há jogadores suficientes para iniciar o jogo! Cancelando...",
  EMBED_TITLE: "Nova caçada!",
  EMBED_DESCRIPTION:
    "A lua sobe aos céus simbolizando o perigo se aproximando da vila!",
};

export const data = new SlashCommandBuilder()
  .setName("start")
  .setDescription("Inicia um novo jogo");

export async function execute(
  interaction: ChatInputCommandInteraction
): Promise<void> {
  const context = createGameContext(interaction);
  if (!context) {
    await interaction.reply({
      content: "Este comando precisa ser usado em um canal de texto.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (gameManager.hasGame(interaction.channelId)) {
    await interaction.reply({
      content: MESSAGES.GAME_EXISTS,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  await interaction.deferReply();

  const gameState: GameState = {
    players: new Map(),
    botUsers: new Map(),
    deadPlayers: new Map(),
    status: "waiting",
    startTime: Date.now(),
    hasUsedSkill: new Map(),
    votes: new Map(),
    playerRoles: new Map(),
    nightKill: new Map(),
    nightSkills: new Map(),
    playerSkillUsage: new Map(),
    nightProtection: new Map(),
    loveUnion: new Map(),
    cantUseSkill: new Map(),
    hasVoted: new Set(),
  };
  gameManager.setGame(interaction.channelId, gameState);
  console.log(`New game started in channel ${interaction.channelId}`);

  const button = new ButtonBuilder()
    .setCustomId("join-game")
    .setLabel("Entrar")
    .setStyle(ButtonStyle.Primary);

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(button);
  const gameEmbed = new EmbedBuilder()
    .setColor(0x0099ff)
    .setTitle(MESSAGES.EMBED_TITLE)
    .setDescription(MESSAGES.EMBED_DESCRIPTION)
    .setImage(
      "https://i.pinimg.com/originals/be/75/55/be7555b15ad63c2d5ec78e5f3142ff49.gif"
    );

  await interaction.editReply({
    embeds: [gameEmbed],
    components: [row],
  });

  void runGame(context).catch((error) => {
    console.error(
      `Game loop failed in channel ${context.channelId}; removing game:`,
      error
    );
    gameManager.removeGame(context.channelId);
  });
}

async function runGame(context: GameContext): Promise<void> {
  await setTimeout(60000);

  const game = gameManager.getGame(context.channelId);
  if (!game) {
    console.log(`Game not found after timeout in channel ${context.channelId}`);
    return;
  }

  const botsToAdd = 9 - game.players.size;
  if (botsToAdd > 0) {
    createBotPlayers(game, botsToAdd);
    console.log(
      `Added ${botsToAdd} bot players to game in channel ${context.channelId}`
    );
  }
  await setTimeout(2000);

  if (game.players.size < 2) {
    await context.channel.send(MESSAGES.NOT_ENOUGH_PLAYERS);
    gameManager.removeGame(context.channelId);
    console.log(
      `Game cancelled in channel ${context.channelId} due to insufficient players`
    );
    return;
  }

  await handleNewRound(context);
}
