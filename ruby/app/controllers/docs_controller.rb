require 'json'

class DocsController < ApplicationController
  def show
    @vault = Vault.find(params[:vault_id])
    @doc = @vault.docs.find(params[:id])

    # Load content from the json file if it exists
    if @doc.doc_file.present?
      file_path = Rails.root.join("..", "frontend", "public", "docs", @doc.doc_file)
      if File.exist?(file_path)
        @doc_content = JSON.parse(File.read(file_path))
      end
    end
  end
end
