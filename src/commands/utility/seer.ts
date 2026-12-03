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

export const data = new SlashCommandBuilder()
  .setName("videncia")
  .setDescription("Escolha um jogador para descobrir seu papel")
  .addStringOption((option) =>
    option
      .setName("jogador")
      .setDescription("O jogador que você quer prever o papel")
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
      content: "Ocorreu um erro!",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const targetId = interaction.options.getString("jogador", true);
  if (!game.players.has(targetId)) {
    await interaction.reply({
      content: "Este jogador não é válido!",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (game.hasUsedSkill.has(interaction.user.id)) {
    await interaction.reply({
      content: "Você não pode usar esse comando!",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const userRole = game.playerRoles.get(interaction.user.id);
  if (userRole?.name !== "Vidente") {
    await interaction.reply({
      content: "Você não é um vidente!",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (game.status !== "night") {
    await interaction.reply({
      content: "Não pode usar esse comando agora!",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (!game.players.has(interaction.user.id)) {
    await interaction.reply({
      content: "Você não está participando deste jogo!",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const canUseSkill = !game.cantUseSkill.get(interaction.user.id);
  if (!canUseSkill) {
    await interaction.reply({
      content: "Você não pode usar este comando agora!",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  let target: { id: string; username: string } | string = targetId;
  let isTargetABot = targetId.includes("bot_");
  if (!isTargetABot) {
    try {
      target = await interaction.client.users.fetch(targetId);
      if (target.id === interaction.user.id) {
        await interaction.reply({
          content: "Você não pode usar esse em você mesmo!",
          flags: MessageFlags.Ephemeral,
        });
        return;
      }
      if (!game.players.has(target.id)) {
        await interaction.reply({
          content: "Este jogador não está participando do jogo!",
          flags: MessageFlags.Ephemeral,
        });
        return;
      }
    } catch (error) {
      await interaction.reply({
        content: "Erro ao buscar o jogador!",
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
  }

  game.nightSkills.set(interaction.user.id, targetId);
  game.hasUsedSkill.set(interaction.user.id, true);
  logRoleAction("night", "inspect", userRole.name, interaction.user.id, targetId);

  const username = isTargetABot
    ? game.botUsers.get(targetId)!
    : (target as User).username;
  await interaction.reply({
    content: `Voto para prever o papel de ${username} foi registrado!`,
    flags: MessageFlags.Ephemeral,
  });
}
