import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export const CATEGORIAS_ALBUM = [
  'CELEBRACOES',
  'ENCONTROS_ESPECIAIS',
  'EVENTOS_COMUNITARIOS',
  'ATIVIDADES_CATEQUETICAS',
] as const;
export const AUTORIZACOES_IMAGEM = [
  'NAO_INFORMADA',
  'SEM_PESSOAS_IDENTIFICAVEIS',
  'ADULTOS_AUTORIZADOS',
  'MENORES_AUTORIZADOS_RESPONSAVEIS',
] as const;

export class PeriodoMatriculaDto {
  @IsBoolean() ativo: boolean;
  @IsOptional() @IsDateString() dataAbertura?: string | null;
  @IsOptional() @IsDateString() dataEncerramento?: string | null;
  @IsOptional() @IsString() @MaxLength(3000) orientacoes?: string | null;
  @IsOptional() @IsString() @MaxLength(1000) mensagemEncerramento?: string | null;
}

export class ParceiroDto {
  @IsString() @MinLength(2) @MaxLength(120) nome: string;
  @IsOptional() @IsString() @MaxLength(2000) descricao?: string;
  @IsOptional() @IsString() @MaxLength(200) contato?: string;
  @IsOptional() @IsUrl({ protocols: ['http', 'https'], require_protocol: true }) @MaxLength(300) site?: string;
  @IsOptional() @IsBoolean() ativo?: boolean;
  @IsOptional() @IsBoolean() destaque?: boolean;
}

export class ParceiroPatchDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(120) nome?: string;
  @IsOptional() @IsString() @MaxLength(2000) descricao?: string;
  @IsOptional() @IsString() @MaxLength(200) contato?: string;
  @IsOptional() @IsUrl({ protocols: ['http', 'https'], require_protocol: true }) @MaxLength(300) site?: string;
  @IsOptional() @IsBoolean() ativo?: boolean;
  @IsOptional() @IsBoolean() destaque?: boolean;
}

export class ProdutoDto {
  @IsString() parceiroId: string;
  @IsString() @MinLength(2) @MaxLength(160) nome: string;
  @IsOptional() @IsString() @MaxLength(3000) descricao?: string;
  @Type(() => Number) @IsInt() @Min(100) @Max(100_000_000) precoCentavos: number;
  @IsOptional() @IsBoolean() disponivel?: boolean;
  @IsOptional() @IsBoolean() publicado?: boolean;
}

export class ProdutoPatchDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(160) nome?: string;
  @IsOptional() @IsString() @MaxLength(3000) descricao?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(100) @Max(100_000_000) precoCentavos?: number;
  @IsOptional() @IsBoolean() disponivel?: boolean;
  @IsOptional() @IsBoolean() publicado?: boolean;
}

export class CompraDto {
  @IsString() @MinLength(2) @MaxLength(120) nome: string;
  @IsEmail() @MaxLength(160) email: string;
}

export class DoacaoDto {
  @Type(() => Number) @IsInt() @Min(500) @Max(5_000_000) valorCentavos: number;
  @IsOptional() @IsString() @MaxLength(120) nome?: string;
  @IsOptional() @IsEmail() @MaxLength(160) email?: string;
  @IsOptional() @IsBoolean() anonima?: boolean;
}

export class DoacaoConfigDto {
  @IsOptional() @IsBoolean() ativa?: boolean;
  @IsOptional() @IsString() @MaxLength(1000) finalidade?: string;
  @IsOptional() @IsString() @MaxLength(300) recebedor?: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(6)
  @IsInt({ each: true })
  @Min(500, { each: true })
  @Max(5_000_000, { each: true })
  valoresSugeridos?: number[];
  /** Somente Administrador. Nunca é devolvido em nenhuma resposta. */
  @IsOptional() @IsString() @MinLength(20) @MaxLength(500) accessToken?: string;
}

export class AlbumDto {
  @IsString() @MinLength(2) @MaxLength(160) titulo: string;
  @IsOptional() @IsString() @MaxLength(2000) descricao?: string;
  @IsOptional() @IsDateString() dataEvento?: string;
  @IsIn(CATEGORIAS_ALBUM as unknown as string[]) categoria: (typeof CATEGORIAS_ALBUM)[number];
  @IsOptional()
  @IsIn(AUTORIZACOES_IMAGEM as unknown as string[])
  autorizacaoImagem?: (typeof AUTORIZACOES_IMAGEM)[number];
  @IsOptional() @IsString() @MaxLength(500) autorizacaoObs?: string;
}

export class AlbumPatchDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(160) titulo?: string;
  @IsOptional() @IsString() @MaxLength(2000) descricao?: string;
  @IsOptional() @IsDateString() dataEvento?: string;
  @IsOptional() @IsIn(CATEGORIAS_ALBUM as unknown as string[]) categoria?: (typeof CATEGORIAS_ALBUM)[number];
  @IsOptional()
  @IsIn(AUTORIZACOES_IMAGEM as unknown as string[])
  autorizacaoImagem?: (typeof AUTORIZACOES_IMAGEM)[number];
  @IsOptional() @IsString() @MaxLength(500) autorizacaoObs?: string;
}

export class OrdemFotosDto {
  @IsArray() @ArrayMaxSize(200) @IsString({ each: true }) ids: string[];
}

export class LegendaFotoDto {
  @IsOptional() @IsString() @MaxLength(300) legenda?: string;
}

export class MusicaDto {
  @IsString() @MinLength(2) @MaxLength(160) titulo: string;
  @IsString() @MinLength(2) @MaxLength(160) artista: string;
  @IsOptional() @IsString() @MaxLength(120) tema?: string;
  @IsOptional() @IsString() @MaxLength(1000) descricao?: string;
  /** URL oficial do YouTube ou o ID de 11 caracteres. */
  @IsString() @MaxLength(300) youtube: string;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) etapaIds?: string[];
  @IsOptional() @IsBoolean() publicada?: boolean;
}

export class MusicaPatchDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(160) titulo?: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(160) artista?: string;
  @IsOptional() @IsString() @MaxLength(120) tema?: string;
  @IsOptional() @IsString() @MaxLength(1000) descricao?: string;
  @IsOptional() @IsString() @MaxLength(300) youtube?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) etapaIds?: string[];
  @IsOptional() @IsBoolean() publicada?: boolean;
}
