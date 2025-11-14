@module("process") external exit: int => unit = "exit"

type jjStackConfig = {autoFetch: bool}

@module("../lib/config.js")
external readConfig: unit => promise<jjStackConfig> = "readConfig"

@module("../lib/config.js")
external writeConfig: jjStackConfig => promise<unit> = "writeConfig"

let configCommand = async (
  subCommand: option<string>,
  key: option<string>,
  value: option<string>,
) => {
  switch subCommand {
  | Some("get") =>
    switch key {
    | Some(keyName) => {
        let config = await readConfig()
        switch keyName {
        | "autoFetch" => Console.log(`autoFetch = ${config.autoFetch->Js.String2.make}`)
        | _ => {
            Console.error(`Unknown config key: ${keyName}`)
            Console.error(`Available keys: autoFetch`)
            exit(1)
          }
        }
      }
    | None => {
        Console.error("Usage: jj-stack config get <key>")
        exit(1)
      }
    }
  | Some("set") =>
    switch (key, value) {
    | (Some(keyName), Some(valueStr)) => {
        let config = await readConfig()
        switch keyName {
        | "autoFetch" => {
            let boolValue = switch valueStr {
            | "true" => true
            | "false" => false
            | _ => {
                Console.error(`Invalid value for autoFetch: ${valueStr}`)
                Console.error(`Expected: true or false`)
                exit(1)
                false // unreachable
              }
            }
            let newConfig = {...config, autoFetch: boolValue}
            await writeConfig(newConfig)
            Console.log(`✅ Set autoFetch = ${boolValue->Js.String2.make}`)
          }
        | _ => {
            Console.error(`Unknown config key: ${keyName}`)
            Console.error(`Available keys: autoFetch`)
            exit(1)
          }
        }
      }
    | (Some(_), None) => {
        Console.error("Usage: jj-stack config set <key> <value>")
        exit(1)
      }
    | (None, _) => {
        Console.error("Usage: jj-stack config set <key> <value>")
        exit(1)
      }
    }
  | Some("list") => {
      let config = await readConfig()
      Console.log("Current configuration:")
      Console.log(`  autoFetch = ${config.autoFetch->Js.String2.make}`)
    }
  | _ => {
      Console.error("Usage: jj-stack config <get|set|list> [options]")
      Console.error("")
      Console.error("Commands:")
      Console.error("  get <key>         Get a config value")
      Console.error("  set <key> <value> Set a config value")
      Console.error("  list              List all config values")
      Console.error("")
      Console.error("Available keys: autoFetch")
      exit(1)
    }
  }
}
