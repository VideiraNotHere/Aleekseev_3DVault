namespace AssetVault.Api.Services;

public enum ServiceError
{
    None,
    NotFound,
    Invalid
}

/// <summary>Результат операции сервиса: значение либо вид ошибки с пояснением для клиента.</summary>
public record ServiceResult<T>(T? Value, ServiceError Error = ServiceError.None, string? Message = null)
{
    public bool Ok => Error == ServiceError.None;
    public static ServiceResult<T> Success(T value) => new(value);
    public static ServiceResult<T> NotFound(string message = "Not found") => new(default, ServiceError.NotFound, message);
    public static ServiceResult<T> Invalid(string message) => new(default, ServiceError.Invalid, message);
}
