require "json"

file = File.read(File.join(Rails.root, "..", "frontend", "data", "vaults.json"))
data = JSON.parse(file)

puts "Seeding Vaults and Docs..."

data["vaults"].each do |id, vault_data|
  vault = Vault.find_or_create_by!(name: vault_data["name"]) do |v|
    v.code = vault_data["code"]
  end

  vault_data["items"].each do |item|
    Doc.find_or_create_by!(name: item["name"], vault: vault) do |d|
      d.category = item["category"]
      d.code = item["code"]
      d.status = item["status"]
      d.doc_file = item["docFile"]
    end
  end
end

puts "Seeding complete: #{Vault.count} Vaults, #{Doc.count} Docs."
