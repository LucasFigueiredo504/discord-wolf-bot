import {
  SlashCommandBuilder,
  ChatInputCommandInteraction,
  AutocompleteInteraction,
  User,
  MessageFlags,
} from "discord.js";
import gameManager from "../../game-state";
import { handlePlayersAutocomplete, logRoleAction } from "../../game-handlers";
import { GameState } from "../../types";

const MESSAGES = {
  NO_GAME: "Ocorreu um erro!",
  INVALID_PLAYER: "Este jogador não está participando do jogo!",
  SKILL_USED: "Você não pode usar este comando!",
  NOT_COURTESAN: "Você não é a Cortesã!",
  WRONG_PHASE: "Não pode usar este comando agora!",
  NOT_PARTICIPANT: "Você não está participando deste jogo!",
  SELF_TARGET: "Você não pode usar este em você mesmo!",
  FETCH_ERROR: "Erro ao buscar o jogador!",
  SUCCESS: (username: string) =>
    `Seu voto para visitar ${username} foi registrado!`,
};

export const data = new SlashCommandBuilder()
  .setName("visitar")
  .setDescription(
    "Se você for a cortesã, escolha um usuário para visitar durante a noite e descobrir seu papel"
  )
  .addStringOption((option) =>
    option
      .setName("jogador")
      .setDescription("O jogador que você quer visitar")
      .setRequired(true)
      .setAutocomplete(true)
  );

export async function autocomplete(
  interaction: AutocompleteInteraction
): Promise<void> {
  try {
    const focusedValue = interaction.options.getFocused().toLowerCase();
    const choices: { name: string; value: string }[] = [];
    const game = gameManager.getGame(interaction.channelId);

    if (!game) {
      await interaction.respond([]);
      return;
    }

    if (!game.players.has(interaction.user.id)) {
      await interaction.respond([]);
      return;
    }

    await handlePlayersAutocomplete(game, interaction, focusedValue, choices);
    await interaction.respond(choices.slice(0, 25));
  } catch (error) {
    console.error("Error in autocomplete handler:", error);
    await interaction.respond([]);
  }
}

export async function execute(
  interaction: ChatInputCommandInteraction
): Promise<void> {
  const game = gameManager.getGame(interaction.channelId) as
    | GameState
    | undefined;
  if (!game?.players) {
    await interaction.reply({
      content: MESSAGES.NO_GAME,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const targetId = interaction.options.getString("jogador", true);
  if (!game.players.has(targetId)) {
    await interaction.reply({
      content: MESSAGES.INVALID_PLAYER,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (game.hasUsedSkill.has(interaction.user.id)) {
    await interaction.reply({
      content: MESSAGES.SKILL_USED,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const userRole = game.playerRoles.get(interaction.user.id);
  if (userRole?.name !== "Cortesã") {
    await interaction.reply({
      content: MESSAGES.NOT_COURTESAN,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (game.status !== "night") {
    await interaction.reply({
      content: MESSAGES.WRONG_PHASE,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (!game.players.has(interaction.user.id)) {
    await interaction.reply({
      content: MESSAGES.NOT_PARTICIPANT,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const canUseSkill = !game.cantUseSkill.get(interaction.user.id);
  if (!canUseSkill) {
    await interaction.reply({
      content: MESSAGES.SKILL_USED,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const isTargetABot = targetId.includes("bot_");
  let username: string;
  if (!isTargetABot) {
    try {
      const targetUser = await interaction.client.users.fetch(targetId);
      if (targetUser.id === interaction.user.id) {
        await interaction.reply({
          content: MESSAGES.SELF_TARGET,
          flags: MessageFlags.Ephemeral,
        });
        return;
      }
      username = targetUser.username;
    } catch (error) {
      console.error(`Failed to fetch user ${targetId}: ${error}`);
      await interaction.reply({
        content: MESSAGES.FETCH_ERROR,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
  } else {
    username = game.botUsers.get(targetId) ?? "Unknown Bot";
  }

  game.nightSkills.set(interaction.user.id, targetId);
  game.hasUsedSkill.set(interaction.user.id, true);
  logRoleAction("night", "visit", userRole.name, interaction.user.id, targetId);

  await interaction.reply({
    content: MESSAGES.SUCCESS(username),
    flags: MessageFlags.Ephemeral,
  });
}
