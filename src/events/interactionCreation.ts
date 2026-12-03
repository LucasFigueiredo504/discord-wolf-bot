import {
  Events,
  Interaction,
  ButtonInteraction,
  AutocompleteInteraction,
  ChatInputCommandInteraction,
  User,
} from "discord.js";
import gameManager from "../game-state";

function isUnknownInteraction(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 10062
  );
}

async function handleButton(interaction: ButtonInteraction): Promise<void> {
  if (interaction.customId !== "join-game") return;
  if (!gameManager.tryBeginAction(interaction.channelId, interaction.user.id, "join-game", 1500)) {
    await interaction.reply({
      content: "Aguarde um instante antes de tentar entrar novamente.",
      ephemeral: true,
    });
    return;
  }

  const game = gameManager.getGame(interaction.channelId);
  if (!game || game.status !== "waiting") {
    await interaction.reply({
      content: "Não há um jogo disponível para entrar no momento.",
      ephemeral: true,
    });
    return;
  }

  if (game.players.has(interaction.user.id)) {
    await interaction.reply({
      content: "Você já está participando deste jogo!",
      ephemeral: true,
    });
    return;
  }

  game.players.set(interaction.user.id, interaction.user.id);
  await interaction.reply({
    content: `${interaction.user.username} entrou no jogo!`,
  });
}

export default {
  name: Events.InteractionCreate,
  async execute(interaction: Interaction): Promise<void> {
    if (interaction.isButton()) {
      await handleButton(interaction as ButtonInteraction);
    }

    if (interaction.isAutocomplete()) {
      const command = interaction.client.commands.get(interaction.commandName);
      if (!command) {
        console.error(
          `No command matching ${interaction.commandName} was found.`
        );
        return;
      }
      try {
        if (command.autocomplete) {
          await command.autocomplete(interaction as AutocompleteInteraction);
        }
      } catch (error) {
        console.error(
          `Error handling autocomplete for ${interaction.commandName}:`,
          error
        );
      }
    }

    if (interaction.isChatInputCommand()) {
      if (!gameManager.tryBeginAction(interaction.channelId, interaction.user.id, interaction.commandName, 750)) {
        await interaction.reply({
          content: "Aguarde um instante antes de usar este comando novamente.",
          ephemeral: true,
        });
        return;
      }
      const command = interaction.client.commands.get(interaction.commandName);
      if (!command) {
        console.error(
          `No command matching ${interaction.commandName} was found.`
        );
        return;
      }
      try {
        await command.execute(interaction as ChatInputCommandInteraction);
      } catch (error) {
        if (isUnknownInteraction(error)) {
          console.warn(
            `[WARN] Interaction ${interaction.id} expired before it could be answered.`
          );
          return;
        }
        console.error(
          `Error executing command ${interaction.commandName}:`,
          error
        );
        const content = "There was an error while executing this command!";
        try {
          if (interaction.replied || interaction.deferred) {
            await interaction.followUp({ content, ephemeral: true });
          } else {
            await interaction.reply({ content, ephemeral: true });
          }
        } catch (responseError) {
          if (isUnknownInteraction(responseError)) {
            console.warn(
              `[WARN] Interaction ${interaction.id} expired before the error response could be sent.`
            );
          } else {
            console.error(
              `Could not notify user about failed command ${interaction.commandName}:`,
              responseError
            );
          }
        }
      }
    }
  },
};
