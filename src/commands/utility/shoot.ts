import {
  SlashCommandBuilder,
  ChatInputCommandInteraction,
  AutocompleteInteraction,
  User,
  MessageFlags,
} from "discord.js";
import gameManager from "../../game-state";
import {
  checkForPartnersDeath,
  createGameContext,
  handlePlayersAutocomplete,
  logRoleAction,
} from "../../game-handlers";

export const data = new SlashCommandBuilder()
  .setName("tiro")
  .setDescription(
    "Se você for o atirador, escolha um usuário para atirar durante o dia"
  )
  .addStringOption((option) =>
    option
      .setName("jogador")
      .setDescription("O jogador que você quer atirar")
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
  const context = createGameContext(interaction);
  if (!context) {
    await interaction.reply({
      content: "Este comando precisa ser usado em um canal de texto.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const game = gameManager.getGame(interaction.channelId);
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
  if (userRole?.name !== "Atirador") {
    await interaction.reply({
      content: "Você não pode usar esse comando!",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (game.status !== "morning-results") {
    await interaction.reply({
      content: "Não é possível usar este comando agora!",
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

  const skillUsage = game.playerSkillUsage.get(interaction.user.id) || 0;
  if (skillUsage >= 2) {
    await interaction.reply({
      content: "Você não possui mais balas!",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  let target: User | string = targetId;
  const isTargetABot = targetId.includes("bot_");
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

  const targetRole = game.playerRoles.get(targetId);
  if (!targetRole) {
    await interaction.reply({
      content: "Erro: Jogador alvo não encontrado!",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const username = isTargetABot
    ? game.botUsers.get(targetId)!
    : (target as User).username;

  game.playerSkillUsage.set(interaction.user.id, skillUsage + 1);
  game.deadPlayers.set(targetId, targetRole);
  game.players.delete(targetId);
  game.hasUsedSkill.set(interaction.user.id, true);
  logRoleAction(
    "day",
    "shoot",
    userRole.name,
    interaction.user.id,
    targetId
  );

  await interaction.reply({
    content: `Seu voto para atirar em ${username} foi registrado!`,
    flags: MessageFlags.Ephemeral,
  });
  await context.channel.send(
    `💥BAANG! Um tiro ecoa em meio a multidão, se trata de ${interaction.user.username} que acabou de atirar em ${username}!\n${username} era o ${targetRole.name}`
  );
  await checkForPartnersDeath(context, game);
}
